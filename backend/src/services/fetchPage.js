import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { validateUrl } from "../utils/validateUrl.js";
import { FetchError } from "../utils/errors.js";
import { emitDiagnostic } from "../utils/diagnostics.js";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const TRANSIENT_HTTP_STATUSES = new Set([429, 503]);
const HTML_CONTENT_TYPE_RE = /^(text\/html|application\/xhtml\+xml)(?:\s*;|$)/i;
const PDF_CONTENT_TYPE_RE = /^(application\/pdf)(?:\s*;|$)/i;
const DEFAULT_USER_AGENT =
  "SmartSlice/1.0 (+https://github.com/sohamramshette/Flame-2.0; research-extraction-agent)";
function getUserAgent() {
  return process.env.FETCH_USER_AGENT || DEFAULT_USER_AGENT;
}
const MAX_TRANSIENT_RETRIES = 1;
const MAX_RETRY_DELAY_MS = 2000;

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return 300;
  const raw = String(headerValue).trim();
  if (/^\d+$/.test(raw)) {
    return Math.min(MAX_RETRY_DELAY_MS, Math.max(100, Number(raw) * 1000));
  }
  const dateMs = Date.parse(raw);
  if (!Number.isNaN(dateMs)) {
    return Math.min(MAX_RETRY_DELAY_MS, Math.max(100, dateMs - Date.now()));
  }
  return 300;
}

function parsePositiveInt(raw, fallback, name) {
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid configuration: ${name} must be a positive integer.`);
  }
  return parsed;
}

function parseNonNegativeInt(raw, fallback, name) {
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid configuration: ${name} must be a non-negative integer.`);
  }
  return parsed;
}

export function getFetchConfig(overrides = {}) {
  return {
    timeoutMs: overrides.timeoutMs ?? parsePositiveInt(process.env.FETCH_TIMEOUT_MS, 10000, "FETCH_TIMEOUT_MS"),
    maxBytes: overrides.maxBytes ?? parsePositiveInt(process.env.FETCH_MAX_BYTES, 4194304, "FETCH_MAX_BYTES"),
    maxRedirects: overrides.maxRedirects ?? parseNonNegativeInt(process.env.FETCH_MAX_REDIRECTS, 3, "FETCH_MAX_REDIRECTS")
  };
}

// Validate default env configuration at module load time.
getFetchConfig();

/**
 * Creates a DNS lookup function pinned to the already-validated public IP addresses.
 * This prevents DNS rebinding between URL validation and TCP/TLS connection.
 */
export function createPinnedLookup(addresses) {
  return (_hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "object" && options !== null ? options : {};
    const candidates = opts.family
      ? addresses.filter((entry) => entry.family === opts.family)
      : addresses;

    if (!candidates.length) {
      const error = new Error("No validated public address matches the requested address family.");
      error.code = "EAI_ADDRFAMILY";
      cb(error);
      return;
    }

    if (opts.all) {
      cb(null, candidates);
      return;
    }

    cb(null, candidates[0].address, candidates[0].family);
  };
}

function extractBaseContentType(headerValue, allowPdf = false) {
  const raw = String(headerValue || "").trim();
  const htmlMatch = raw.match(HTML_CONTENT_TYPE_RE);
  if (htmlMatch) return htmlMatch[1].toLowerCase();
  if (allowPdf) {
    const pdfMatch = raw.match(PDF_CONTENT_TYPE_RE);
    if (pdfMatch) return pdfMatch[1].toLowerCase();
  }
  return null;
}

function withUpstreamStatus(error, statusCode) {
  if (Number.isInteger(statusCode)) {
    error.upstreamStatus = statusCode;
  }
  return error;
}

function decodeHtml(buffer, contentTypeHeader) {
  const charsetMatch = String(contentTypeHeader || "").match(/charset=([^;\s]+)/i);
  const charset = charsetMatch?.[1]?.replace(/["']/g, "") || "utf-8";
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return buffer.toString("utf8");
  }
}

function createDecompressor(encoding) {
  const normalized = String(encoding || "").trim().toLowerCase();
  if (!normalized || normalized === "identity") {
    return null;
  }
  if (normalized === "gzip" || normalized === "x-gzip") {
    return zlib.createGunzip();
  }
  if (normalized === "deflate") {
    return zlib.createInflate();
  }
  if (normalized === "br") {
    return zlib.createBrotliDecompress();
  }
  throw new FetchError("UNSUPPORTED_CONTENT_TYPE", "Unsupported response encoding.", 415);
}

function performSingleRequest({ url, hostname, addresses, timeoutMs, maxBytes, requestImpl, allowPdf = false, cookieHeader = null }) {
  return new Promise((resolve, reject) => {
    const lookup = createPinnedLookup(addresses);
    const transport = requestImpl || (url.protocol === "https:" ? https.request : http.request);
    const isHttps = url.protocol === "https:";
    const AgentClass = isHttps ? https.Agent : http.Agent;
    const agent = requestImpl ? undefined : new AgentClass({ lookup, keepAlive: false });

    let settled = false;
    let activeStream = null;
    let req = null;

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (agent) {
        agent.destroy();
      }
      if (err) {
        reject(err);
      } else {
        resolve(value);
      }
    };

    const timer = setTimeout(() => {
      if (activeStream && !activeStream.destroyed) {
        activeStream.destroy();
      }
      if (req && !req.destroyed) {
        req.destroy();
      }
      finish(new FetchError("UPSTREAM_TIMEOUT", "The webpage request timed out.", 504));
    }, timeoutMs);

    const requestOptions = {
      protocol: url.protocol,
      hostname,
      port: url.port ? Number(url.port) : isHttps ? 443 : 80,
      path: `${url.pathname}${url.search}`,
      method: "GET",
      lookup,
      agent,
      ...(isHttps ? { servername: hostname, rejectUnauthorized: true } : {}),
      headers: {
        Host: url.host,
        Accept: "text/html, application/xhtml+xml;q=0.9",
        "Accept-Encoding": "identity",
        "User-Agent": getUserAgent(),
        ...(cookieHeader ? { Cookie: cookieHeader } : {})
      }
    };

    req = transport(requestOptions, (res) => {
      activeStream = res;
      const statusCode = res.statusCode || 0;

      if (REDIRECT_STATUSES.has(statusCode)) {
        res.resume();
        finish(null, {
          isRedirect: true,
          statusCode,
          location: res.headers.location
        });
        return;
      }

      if (statusCode < 200 || statusCode >= 400) {
        const retryAfter = res.headers["retry-after"];
        res.resume();
        if (TRANSIENT_HTTP_STATUSES.has(statusCode)) {
          finish(null, {
            isRedirect: false,
            isTransientError: true,
            statusCode,
            retryAfterMs: parseRetryAfterMs(retryAfter)
          });
          return;
        }
        const error = new FetchError(
          "UPSTREAM_HTTP_ERROR",
          `The webpage server returned HTTP ${statusCode}.`,
          502
        );
        error.upstreamStatus = statusCode;
        finish(error);
        return;
      }

      const rawContentType = String(res.headers["content-type"] || "");
      const baseContentType = extractBaseContentType(rawContentType, Boolean(allowPdf));
      if (!baseContentType) {
        res.resume();
        finish(withUpstreamStatus(
          new FetchError(
            "UNSUPPORTED_CONTENT_TYPE",
            "The URL did not return supported HTML content.",
            415
          ),
          statusCode
        ));
        return;
      }

      const contentLength = res.headers["content-length"];
      if (contentLength !== undefined && Number(contentLength) > maxBytes) {
        res.destroy();
        req.destroy();
        finish(withUpstreamStatus(
          new FetchError(
            "RESPONSE_TOO_LARGE",
            "The webpage exceeded the maximum allowed response size.",
            413
          ),
          statusCode
        ));
        return;
      }

      let decompressor;
      try {
        decompressor = createDecompressor(res.headers["content-encoding"]);
      } catch (err) {
        res.destroy();
        req.destroy();
        finish(withUpstreamStatus(err, statusCode));
        return;
      }

      let rawBytes = 0;
      let decodedBytes = 0;
      const chunks = [];

      const abortTooLarge = () => {
        if (decompressor && !decompressor.destroyed) decompressor.destroy();
        if (!res.destroyed) res.destroy();
        if (!req.destroyed) req.destroy();
        finish(withUpstreamStatus(
          new FetchError(
            "RESPONSE_TOO_LARGE",
            "The webpage exceeded the maximum allowed response size.",
            413
          ),
          statusCode
        ));
      };

      res.on("data", (chunk) => {
        rawBytes += chunk.length;
        if (rawBytes > maxBytes) {
          abortTooLarge();
        }
      });

      res.on("error", () => {
        if (decompressor && !decompressor.destroyed) decompressor.destroy();
        finish(withUpstreamStatus(
          new FetchError("NETWORK_ERROR", "Failed while reading the webpage response.", 502),
          statusCode
        ));
      });

      const outputStream = decompressor ? res.pipe(decompressor) : res;
      activeStream = outputStream;

      outputStream.on("data", (chunk) => {
        decodedBytes += chunk.length;
        if (decodedBytes > maxBytes) {
          abortTooLarge();
          return;
        }
        chunks.push(chunk);
      });

      outputStream.on("end", () => {
        if (settled) return;
        const body = Buffer.concat(chunks);
        if (baseContentType === "application/pdf") {
          finish(null, {
            isRedirect: false,
            statusCode,
            contentType: baseContentType,
            pdfBuffer: body
          });
          return;
        }
        const html = decodeHtml(body, rawContentType);
        finish(null, {
          isRedirect: false,
          statusCode,
          contentType: baseContentType,
          html
        });
      });

      outputStream.on("error", () => {
        if (!res.destroyed) res.destroy();
        if (!req.destroyed) req.destroy();
        finish(withUpstreamStatus(
          new FetchError("NETWORK_ERROR", "Failed while decoding the webpage response.", 502),
          statusCode
        ));
      });
    });

    req.on("error", (err) => {
      if (err instanceof FetchError) {
        finish(err);
        return;
      }
      finish(new FetchError("NETWORK_ERROR", "Failed to connect to the target webpage.", 502));
    });

    req.end();
  });
}

/**
 * Securely fetches a static public HTML webpage with SSRF protection,
 * DNS pinning, redirect validation, streaming byte limits, and timeout enforcement.
 */
export async function fetchPage(inputUrl, configOverrides = {}, deps = {}) {
  const startedAt = performance.now();
  try {
    const result = await fetchPageInternal(inputUrl, configOverrides, deps);
    emitDiagnostic("fetch.result", {
      requestId: deps.diagnostics?.requestId,
      provider: "webpage",
      resultCount: 1,
      httpStatusCategory: `${Math.floor(result.statusCode / 100)}xx`,
      errorCategory: "none",
      elapsedMs: Math.round(performance.now() - startedAt)
    });
    return result;
  } catch (error) {
    emitDiagnostic("fetch.result", {
      requestId: deps.diagnostics?.requestId,
      provider: "webpage",
      resultCount: 0,
      httpStatusCategory: Number.isInteger(error?.upstreamStatus)
        ? `${Math.floor(error.upstreamStatus / 100)}xx`
        : "unknown",
      errorCategory: error?.code === "UPSTREAM_HTTP_ERROR" &&
        Number.isInteger(error.upstreamStatus)
        ? `upstream_http_${error.upstreamStatus}`
        : (typeof error?.code === "string" ? error.code.toLowerCase() : "fetch_error"),
      elapsedMs: Math.round(performance.now() - startedAt)
    });
    throw error;
  }
}

async function fetchPageInternal(inputUrl, configOverrides = {}, deps = {}) {
  const config = getFetchConfig(configOverrides);
  const deadline = Date.now() + config.timeoutMs;
  let currentUrl = inputUrl;

  for (let redirectCount = 0; redirectCount <= config.maxRedirects; redirectCount += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new FetchError("UPSTREAM_TIMEOUT", "The webpage request timed out.", 504);
    }

    const { url, hostname, addresses } = await validateUrl(
      currentUrl,
      deps.resolveHost,
      remainingMs
    );

    let outcome;
    for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt += 1) {
      const timeLeftForRequest = deadline - Date.now();
      if (timeLeftForRequest <= 0) {
        throw new FetchError("UPSTREAM_TIMEOUT", "The webpage request timed out.", 504);
      }

      const requestedOrigin = new URL(inputUrl).origin;
      const cookieForThisHop =
        typeof configOverrides.cookieHeader === "string" &&
        configOverrides.cookieHeader.trim() &&
        url.origin === requestedOrigin
          ? configOverrides.cookieHeader.trim()
          : null;
      outcome = await performSingleRequest({
        url,
        hostname,
        addresses,
        timeoutMs: timeLeftForRequest,
        maxBytes: config.maxBytes,
        requestImpl: deps.requestImpl,
        allowPdf: Boolean(configOverrides.allowPdf),
        cookieHeader: cookieForThisHop
      });

      if (!outcome.isTransientError) {
        break;
      }

      const canRetry =
        attempt < MAX_TRANSIENT_RETRIES &&
        Date.now() + outcome.retryAfterMs < deadline;
      if (!canRetry) {
        const error = new FetchError(
          "UPSTREAM_HTTP_ERROR",
          `The webpage server returned HTTP ${outcome.statusCode}.`,
          502
        );
        error.upstreamStatus = outcome.statusCode;
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, outcome.retryAfterMs));
    }

    if (outcome.isRedirect) {
      if (redirectCount === config.maxRedirects) {
        throw new FetchError("TOO_MANY_REDIRECTS", "The webpage exceeded the maximum redirect limit.", 502);
      }
      if (!outcome.location) {
        throw new FetchError("NETWORK_ERROR", "The webpage returned a redirect without a location.", 502);
      }
      try {
        currentUrl = new URL(outcome.location, url.href).href;
      } catch {
        throw new FetchError("INVALID_URL", "The webpage returned an invalid redirect location.", 502);
      }
      continue;
    }

    return {
      requestedUrl: inputUrl,
      finalUrl: url.href,
      statusCode: outcome.statusCode,
      contentType: outcome.contentType,
      html: outcome.html,
      ...(outcome.pdfBuffer ? { pdfBuffer: outcome.pdfBuffer } : {}),
      fetchedAt: new Date().toISOString()
    };
  }

  throw new FetchError("TOO_MANY_REDIRECTS", "The webpage exceeded the maximum redirect limit.", 502);
}
