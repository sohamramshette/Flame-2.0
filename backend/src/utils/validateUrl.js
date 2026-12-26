import dns from "node:dns/promises";
import net from "node:net";
import ipaddr from "ipaddr.js";
import { AppError } from "./errors.js";

const blockedHostnames = new Set(["localhost", "localhost.localdomain"]);

function isPublicAddress(address) {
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

export async function validateUrl(
  input,
  resolveHost = dns.lookup,
  timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || 10000)
) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new AppError("A valid absolute URL is required.", 400, "INVALID_URL");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new AppError("Only HTTP and HTTPS URLs are supported.", 400, "INVALID_URL_SCHEME");
  }
  if (url.username || url.password) {
    throw new AppError("URLs containing credentials are not allowed.", 400, "INVALID_URL");
  }

  const hostname = normalizeHostname(url.hostname);
  if (
    !hostname ||
    blockedHostnames.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new AppError("The URL host is not publicly accessible.", 400, "BLOCKED_HOST");
  }

  if (net.isIP(hostname)) {
    if (!isPublicAddress(hostname)) {
      throw new AppError("The URL host is not publicly accessible.", 400, "BLOCKED_ADDRESS");
    }
    return { url, addresses: [{ address: hostname, family: net.isIP(hostname) }] };
  }

  let records;
  let dnsTimer;
  try {
    records = await Promise.race([
      resolveHost(hostname, { all: true, verbatim: true }),
      new Promise((_, reject) => {
        dnsTimer = setTimeout(() => reject(new Error("DNS lookup timed out.")), timeoutMs);
      })
    ]);
  } catch {
    throw new AppError("The URL host could not be resolved.", 400, "DNS_LOOKUP_FAILED");
  } finally {
    clearTimeout(dnsTimer);
  }

  if (!records.length || records.some(({ address }) => !isPublicAddress(address))) {
    throw new AppError("The URL host resolves to a non-public address.", 400, "BLOCKED_ADDRESS");
  }

  return {
    url,
    addresses: records.map(({ address, family }) => ({ address, family }))
  };
}

export { isPublicAddress };
