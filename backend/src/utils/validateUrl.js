import dns from "node:dns/promises";
import net from "node:net";
import ipaddr from "ipaddr.js";
import { FetchError } from "./errors.js";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata"
]);

const ALLOWED_PORTS = {
  "http:": "80",
  "https:": "443"
};

export function isPublicAddress(address) {
  try {
    let parsed = ipaddr.parse(address);
    if (parsed.kind() === "ipv6" && parsed.isIPv4MappedAddress()) {
      parsed = parsed.toIPv4Address();
    }
    return parsed.range() === "unicast";
  } catch {
    return false;
  }
}

function normalizeHostname(hostname) {
  return hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
}

function isBlockedHostname(hostname) {
  return (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  );
}

/**
 * Validates an input URL, enforces HTTP/HTTPS + standard ports (80/443),
 * blocks local/private/reserved/metadata destinations, and resolves DNS
 * so callers can pin the connection to validated public IP addresses.
 */
export async function validateUrl(
  input,
  resolveHost = dns.lookup,
  timeoutMs = Number(process.env.FETCH_TIMEOUT_MS || 10000)
) {
  if (typeof input !== "string" || !input.trim()) {
    throw new FetchError("INVALID_URL", "A valid absolute URL is required.", 400);
  }

  let url;
  try {
    url = new URL(input);
  } catch {
    throw new FetchError("INVALID_URL", "A valid absolute URL is required.", 400);
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new FetchError("INVALID_URL", "Only HTTP and HTTPS URLs are supported.", 400);
  }

  if (url.username || url.password) {
    throw new FetchError("INVALID_URL", "URLs containing credentials are not allowed.", 400);
  }

  const expectedPort = ALLOWED_PORTS[url.protocol];
  if (url.port && url.port !== expectedPort) {
    throw new FetchError(
      "BLOCKED_DESTINATION",
      "Only standard public HTTP (80) and HTTPS (443) ports are permitted.",
      400
    );
  }

  const hostname = normalizeHostname(url.hostname);
  if (isBlockedHostname(hostname)) {
    throw new FetchError("BLOCKED_DESTINATION", "The URL host is not publicly accessible.", 400);
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion) {
    if (!isPublicAddress(hostname)) {
      throw new FetchError("BLOCKED_DESTINATION", "The URL address is not publicly accessible.", 400);
    }
    return {
      url,
      hostname,
      addresses: [{ address: hostname, family: ipVersion }]
    };
  }

  let records;
  let dnsTimer;
  try {
    records = await Promise.race([
      resolveHost(hostname, { all: true, verbatim: true }),
      new Promise((_, reject) => {
        dnsTimer = setTimeout(() => {
          const err = new Error("DNS lookup timed out.");
          err.code = "ETIMEDOUT";
          reject(err);
        }, timeoutMs);
      })
    ]);
  } catch (err) {
    if (err?.code === "ETIMEDOUT") {
      throw new FetchError("UPSTREAM_TIMEOUT", "DNS resolution timed out.", 504);
    }
    throw new FetchError("DNS_RESOLUTION_FAILED", "The URL host could not be resolved.", 502);
  } finally {
    clearTimeout(dnsTimer);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new FetchError("DNS_RESOLUTION_FAILED", "The URL host could not be resolved.", 502);
  }

  if (records.some(({ address }) => !isPublicAddress(address))) {
    throw new FetchError(
      "BLOCKED_DESTINATION",
      "The URL host resolves to a non-public address.",
      400
    );
  }

  return {
    url,
    hostname,
    addresses: records.map(({ address, family }) => ({ address, family }))
  };
}
