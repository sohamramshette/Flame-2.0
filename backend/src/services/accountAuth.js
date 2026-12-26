import http from "node:http";
import https from "node:https";
import { validateUrl } from "../utils/validateUrl.js";
import { createPinnedLookup } from "./fetchPage.js";

const SESSION_TTL_MS = 5 * 60 * 1000;
const MAX_SESSIONS = 100;
const AUTH_TIMEOUT_MS = 4500;

const sessionCache = new Map();

function getSessionKey(origin, username) {
  return `${origin}|${username}`;
}

function getCachedCookie(origin, username) {
  const key = getSessionKey(origin, username);
  const entry = sessionCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sessionCache.delete(key);
    return null;
  }
  return entry.cookie;
}

function setCachedCookie(origin, username, cookie) {
  if (!cookie) return;
  const key = getSessionKey(origin, username);
  if (sessionCache.has(key)) sessionCache.delete(key);
  sessionCache.set(key, { cookie, expiresAt: Date.now() + SESSION_TTL_MS });
  while (sessionCache.size > MAX_SESSIONS) {
    sessionCache.delete(sessionCache.keys().next().value);
  }
}

export function clearAccountSessionCache() {
  sessionCache.clear();
}

function parseSetCookieHeaders(setCookieHeader) {
  const rawList = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const pairs = [];
  for (const raw of rawList) {
    const firstPart = String(raw || "").split(";")[0]?.trim();
    if (firstPart && firstPart.includes("=")) {
      pairs.push(firstPart);
    }
  }
  return pairs.join("; ");
}

function sendPinnedRequest(targetUrl, method, headers, body, resolveHost) {
  return new Promise(async (resolve, reject) => {
    try {
      const { url, hostname, addresses } = await validateUrl(targetUrl, resolveHost, AUTH_TIMEOUT_MS);
      const isHttps = url.protocol === "https:";
      const transport = isHttps ? https.request : http.request;
      const AgentClass = isHttps ? https.Agent : http.Agent;
      const lookup = createPinnedLookup(addresses);
      const agent = new AgentClass({ lookup, keepAlive: false });

      const req = transport(
        {
          protocol: url.protocol,
          hostname,
          port: url.port ? Number(url.port) : isHttps ? 443 : 80,
          path: `${url.pathname}${url.search}`,
          method,
          lookup,
          agent,
          ...(isHttps ? { servername: hostname, rejectUnauthorized: true } : {}),
          headers: {
            Host: url.host,
            "User-Agent": process.env.FETCH_USER_AGENT || "SmartSlice/1.0",
            ...headers
          }
        },
        (res) => {
          const chunks = [];
          let total = 0;
          res.on("data", (c) => {
            total += c.length;
            if (total <= 262144) chunks.push(c);
          });
          res.on("end", () => {
            agent.destroy();
            resolve({
              statusCode: res.statusCode || 0,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8")
            });
          });
        }
      );
      req.setTimeout(AUTH_TIMEOUT_MS, () => {
        req.destroy(new Error("Auth request timed out"));
      });
      req.on("error", (err) => {
        agent.destroy();
        reject(err);
      });
      if (body) req.write(body);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

function extractHiddenFields(html) {
  const fields = {};
  for (const m of String(html || "").matchAll(/<input\b[^>]*type=["']hidden["'][^>]*>/gi)) {
    const tag = m[0];
    const nameMatch = tag.match(/\bname=["']([^"']+)["']/i);
    const valMatch = tag.match(/\bvalue=["']([^"']*)["']/i);
    if (nameMatch) {
      fields[nameMatch[1]] = valMatch ? valMatch[1] : "";
    }
  }
  return fields;
}

/**
 * Resolves a Cookie header for an optional agent-search/1 `account` object.
 * Uses `account.cookie` directly when provided, or performs a single SSRF-safe
 * form login to `account.login_url` and caches the resulting session cookie.
 * Never logs credentials, cookies, or login URLs.
 */
export async function resolveAccountCookie(account, targetUrl, deps = {}) {
  if (!account || typeof account !== "object") return null;
  if (typeof account.cookie === "string" && account.cookie.trim()) {
    return account.cookie.trim();
  }
  if (!account.login_url || !account.username || !account.password) {
    return null;
  }

  let targetOrigin;
  let loginOrigin;
  try {
    targetOrigin = new URL(targetUrl).origin;
    loginOrigin = new URL(account.login_url).origin;
  } catch {
    return null;
  }

  // Only send credentials/cookies to the same origin as the target URL
  if (targetOrigin !== loginOrigin) {
    return null;
  }

  const cached = getCachedCookie(loginOrigin, account.username);
  if (cached) return cached;

  const requestFn = deps.sendPinnedRequest || sendPinnedRequest;

  try {
    // Step 1: GET login_url for any CSRF hidden fields and initial session cookie
    const getRes = await requestFn(account.login_url, "GET", { Accept: "text/html" }, null, deps.resolveHost);
    const preCookie = parseSetCookieHeaders(getRes.headers?.["set-cookie"]);
    const hidden = extractHiddenFields(getRes.body);

    const form = new URLSearchParams({
      ...hidden,
      username: account.username,
      password: account.password
    }).toString();

    const postRes = await requestFn(
      account.login_url,
      "POST",
      {
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": String(Buffer.byteLength(form, "utf8")),
        ...(preCookie ? { Cookie: preCookie } : {})
      },
      form,
      deps.resolveHost
    );

    const postCookie = parseSetCookieHeaders(postRes.headers?.["set-cookie"]);
    const combinedCookie = postCookie || preCookie || null;
    if (combinedCookie) {
      setCachedCookie(loginOrigin, account.username, combinedCookie);
    }
    return combinedCookie;
  } catch {
    return null;
  }
}
