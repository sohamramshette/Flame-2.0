import axios from "axios";
import http from "node:http";
import https from "node:https";
import { validateUrl } from "../utils/validateUrl.js";
import { AppError } from "../utils/errors.js";

const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const maxRedirects = 5;

function createPinnedLookup(addresses) {
  return (hostname, options, callback) => {
    const candidates = options.family
      ? addresses.filter((entry) => entry.family === options.family)
      : addresses;
    if (!candidates.length) {
      const error = new Error("No validated address matches the requested address family.");
      error.code = "EAI_ADDRFAMILY";
      callback(error);
      return;
    }
    if (options.all) {
      callback(null, candidates);
      return;
    }
    callback(null, candidates[0].address, candidates[0].family);
  };
}

function getRedirectUrl(response, currentUrl) {
  const location = response.headers.location;
  if (!location) {
    throw new AppError("The page returned a redirect without a destination.", 502, "INVALID_REDIRECT");
  }
  try {
    return new URL(location, currentUrl);
  } catch {
    throw new AppError("The page returned an invalid redirect destination.", 502, "INVALID_REDIRECT");
  }
}

export async function fetchHtml(inputUrl, config = {}) {
  const timeout = config.timeoutMs ?? Number(process.env.REQUEST_TIMEOUT_MS || 10000);
  const maxBytes = config.maxResponseBytes ?? Number(process.env.MAX_RESPONSE_BYTES || 2000000);
  let currentUrl = inputUrl;

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    const { url, addresses } = await validateUrl(currentUrl, undefined, timeout);
    const lookup = createPinnedLookup(addresses);
    const httpAgent = new http.Agent({ lookup, keepAlive: false });
    const httpsAgent = new https.Agent({ lookup, keepAlive: false });
    let response;

    try {
      response = await axios.get(url.href, {
        responseType: "arraybuffer",
        timeout,
        maxContentLength: maxBytes,
        maxBodyLength: maxBytes,
        maxRedirects: 0,
        proxy: false,
        httpAgent,
        httpsAgent,
        validateStatus: (status) => status >= 200 && status < 400,
        headers: {
          Accept: "text/html, application/xhtml+xml",
          "User-Agent": "SmartSlice/1.0 (public webpage extraction)"
        }
      });
    } catch (error) {
      if (error.code === "ERR_BAD_RESPONSE" || error.code === "ERR_FR_MAX_BODY_LENGTH_EXCEEDED") {
        throw new AppError("The page exceeded the configured response size limit.", 413, "PAGE_TOO_LARGE");
      }
      const detail = error.response?.status
        ? `The webpage server returned HTTP ${error.response.status}.`
        : `The webpage request failed${error.code ? ` (${error.code})` : ""}.`;
      throw new AppError(detail, 502, "PAGE_FETCH_FAILED");
    } finally {
      httpAgent.destroy();
      httpsAgent.destroy();
    }

    if (redirectStatuses.has(response.status)) {
      if (redirectCount === maxRedirects) {
        throw new AppError("The page exceeded the redirect limit.", 502, "TOO_MANY_REDIRECTS");
      }
      currentUrl = getRedirectUrl(response, url);
      continue;
    }

    const contentType = String(response.headers["content-type"] || "").toLowerCase();
    if (!/^text\/html(?:\s*;|$)|^application\/xhtml\+xml(?:\s*;|$)/.test(contentType)) {
      throw new AppError("The URL did not return supported HTML content.", 415, "UNSUPPORTED_CONTENT_TYPE");
    }

    const body = Buffer.from(response.data);
    if (body.byteLength > maxBytes) {
      throw new AppError("The page exceeded the configured response size limit.", 413, "PAGE_TOO_LARGE");
    }

    let html;
    try {
      const charset = contentType.match(/charset=([^;\s]+)/)?.[1]?.replace(/["']/g, "") || "utf-8";
      html = new TextDecoder(charset).decode(body);
    } catch {
      html = body.toString("utf8");
    }

    return { html, finalUrl: url.href };
  }

  throw new AppError("The page exceeded the redirect limit.", 502, "TOO_MANY_REDIRECTS");
}
