import test from "node:test";
import assert from "node:assert/strict";
import { isPublicAddress, validateUrl } from "../src/utils/validateUrl.js";

const mockPublicDns = async () => [{ address: "93.184.216.34", family: 4 }];

test("allows valid public HTTP and HTTPS URLs", async () => {
  const httpResult = await validateUrl("http://example.com/docs", mockPublicDns);
  assert.equal(httpResult.url.protocol, "http:");
  assert.deepEqual(httpResult.addresses, [{ address: "93.184.216.34", family: 4 }]);

  const httpsResult = await validateUrl("https://example.com:443/docs", mockPublicDns);
  assert.equal(httpsResult.url.protocol, "https:");
  assert.equal(httpsResult.hostname, "example.com");
});

test("rejects invalid URLs, unsupported protocols, credentials, and non-standard ports", async () => {
  await assert.rejects(validateUrl("not-a-url", mockPublicDns), { code: "INVALID_URL" });
  await assert.rejects(validateUrl("", mockPublicDns), { code: "INVALID_URL" });
  await assert.rejects(validateUrl("file:///etc/passwd", mockPublicDns), { code: "INVALID_URL" });
  await assert.rejects(validateUrl("ftp://example.com/file", mockPublicDns), { code: "INVALID_URL" });
  await assert.rejects(validateUrl("https://user:pass@example.com/", mockPublicDns), { code: "INVALID_URL" });
  await assert.rejects(validateUrl("https://example.com:8443/", mockPublicDns), { code: "BLOCKED_DESTINATION" });
  await assert.rejects(validateUrl("http://example.com:8080/", mockPublicDns), { code: "BLOCKED_DESTINATION" });
});

test("rejects localhost and internal hostnames", async () => {
  for (const url of [
    "http://localhost",
    "http://localhost.",
    "http://sub.localhost",
    "http://service.local",
    "http://api.internal",
    "http://metadata.google.internal/computeMetadata/v1/"
  ]) {
    await assert.rejects(validateUrl(url, mockPublicDns), { code: "BLOCKED_DESTINATION" }, url);
  }
});

test("rejects loopback, private, link-local, metadata, IPv4-mapped IPv6, reserved, and multicast IPs", async () => {
  const unsafeAddresses = [
    "127.0.0.1",
    "10.0.0.1",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.0.1",
    "224.0.0.1",
    "::1",
    "::",
    "fc00::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1"
  ];

  for (const address of unsafeAddresses) {
    assert.equal(isPublicAddress(address), false, `${address} should be classified as non-public`);
  }

  for (const url of [
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://10.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::ffff:127.0.0.1]/",
    "http://224.0.0.1/",
    "http://0.0.0.0/"
  ]) {
    await assert.rejects(validateUrl(url, mockPublicDns), { code: "BLOCKED_DESTINATION" }, url);
  }
});

test("rejects alternate textual IP representations resolving to unsafe destinations", async () => {
  for (const url of [
    "http://2130706433/",
    "http://0177.0.0.1/",
    "http://0x7f000001/"
  ]) {
    await assert.rejects(validateUrl(url, mockPublicDns), { code: "BLOCKED_DESTINATION" }, url);
  }
});

test("rejects hostnames resolving to private or mixed public/private addresses", async () => {
  await assert.rejects(
    validateUrl("https://private.example.com", async () => [
      { address: "10.20.30.40", family: 4 }
    ]),
    { code: "BLOCKED_DESTINATION" }
  );

  await assert.rejects(
    validateUrl("https://mixed.example.com", async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "192.168.1.10", family: 4 }
    ]),
    { code: "BLOCKED_DESTINATION" }
  );
});

test("handles DNS resolution failure and DNS timeout", async () => {
  await assert.rejects(
    validateUrl("https://missing.example.com", async () => {
      const err = new Error("ENOTFOUND");
      err.code = "ENOTFOUND";
      throw err;
    }),
    { code: "DNS_RESOLUTION_FAILED" }
  );

  await assert.rejects(
    validateUrl("https://slow.example.com", () => new Promise(() => {}), 10),
    { code: "UPSTREAM_TIMEOUT" }
  );
});
