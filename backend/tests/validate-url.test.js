import test from "node:test";
import assert from "node:assert/strict";
import { isPublicAddress, validateUrl } from "../src/utils/validateUrl.js";

test("URL validation allows public web addresses and rejects local or reserved addresses", async () => {
  assert.equal((await validateUrl("https://example.com", async () => [
    { address: "93.184.216.34", family: 4 }
  ])).url.protocol, "https:");

  for (const address of [
    "127.0.0.1",
    "10.0.0.1",
    "169.254.1.1",
    "192.168.1.1",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1"
  ]) {
    assert.equal(isPublicAddress(address), false, `${address} should not be public`);
  }

  await assert.rejects(validateUrl("http://localhost"), { code: "BLOCKED_HOST" });
  await assert.rejects(validateUrl("http://127.0.0.1"), { code: "BLOCKED_ADDRESS" });
  await assert.rejects(validateUrl("file:///etc/passwd"), { code: "INVALID_URL_SCHEME" });
  await assert.rejects(
    validateUrl("https://example.com", async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "192.168.1.10", family: 4 }
    ]),
    { code: "BLOCKED_ADDRESS" }
  );
  await assert.rejects(
    validateUrl("https://example.com", () => new Promise(() => {}), 5),
    { code: "DNS_LOOKUP_FAILED" }
  );
});
