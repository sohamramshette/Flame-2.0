import test from "node:test";
import assert from "node:assert/strict";
import { resolveAccountCookie, clearAccountSessionCache } from "../src/services/accountAuth.js";
import { searchPrimaryCitations } from "../src/services/searchProviders/primaryCitationProvider.js";
import { rankSources } from "../src/utils/rankSources.js";

test("resolveAccountCookie performs CSRF form login, caches session, and enforces same-origin", async () => {
  clearAccountSessionCache();

  // Direct cookie passthrough
  const direct = await resolveAccountCookie(
    { cookie: "sid=direct123" },
    "https://forum.example.org/t/4"
  );
  assert.equal(direct, "sid=direct123");

  // Cross-origin guard: login_url origin != targetUrl origin
  let called = 0;
  const crossOrigin = await resolveAccountCookie(
    {
      login_url: "https://evil.example.net/login",
      username: "alice",
      password: "secret"
    },
    "https://forum.example.org/t/4",
    {
      sendPinnedRequest: async () => {
        called += 1;
        return { statusCode: 200, headers: {}, body: "" };
      }
    }
  );
  assert.equal(crossOrigin, null);
  assert.equal(called, 0);

  // Same-origin CSRF form login + session caching
  const calls = [];
  const deps = {
    sendPinnedRequest: async (url, method, headers, body) => {
      calls.push({ url, method, headers, body });
      if (method === "GET") {
        return {
          statusCode: 200,
          headers: { "set-cookie": ["pre=abc; Path=/; HttpOnly"] },
          body: '<form><input type="hidden" name="csrf_token" value="tok999"></form>'
        };
      }
      return {
        statusCode: 302,
        headers: { "set-cookie": ["session=auth_ok; Path=/; HttpOnly"] },
        body: ""
      };
    }
  };

  const account = {
    login_url: "https://forum.example.org/login",
    username: "alice",
    password: "secret"
  };

  const cookie1 = await resolveAccountCookie(account, "https://forum.example.org/t/4", deps);
  assert.equal(cookie1, "session=auth_ok");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].headers.Cookie, "pre=abc");
  assert.match(calls[1].body, /csrf_token=tok999/);
  assert.match(calls[1].body, /username=alice/);

  // Second call hits session cache
  const cookie2 = await resolveAccountCookie(account, "https://forum.example.org/t/99", deps);
  assert.equal(cookie2, "session=auth_ok");
  assert.equal(calls.length, 2);

  clearAccountSessionCache();
});

test("searchPrimaryCitations strips leading 'The ' when resolving SEC company hints", async () => {
  const prevUa = process.env.FETCH_USER_AGENT;
  process.env.FETCH_USER_AGENT = "SmartSliceTest/1.0 (test@example.org)";

  try {
    let capturedUrl = "";
    const results = await searchPrimaryCitations("The Boeing Company FY2018 Form 10-K revenue", {
      fetchImpl: async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          json: async () => ({
            hits: {
              hits: [
                {
                  _id: "0000012927-19-000010:a10-k2018.htm",
                  _source: {
                    ciks: ["0000012927"],
                    display_names: ["BOEING CO (BA) (CIK 0000012927)"],
                    form: "10-K",
                    file_date: "2019-02-08"
                  }
                }
              ]
            }
          })
        };
      }
    });

    assert.match(capturedUrl, /%22Boeing%22/);
    assert.ok(results.length >= 1);
    assert.equal(
      results[0].url,
      "https://www.sec.gov/Archives/edgar/data/12927/000001292719000010/a10-k2018.htm"
    );
  } finally {
    if (prevUa === undefined) delete process.env.FETCH_USER_AGENT;
    else process.env.FETCH_USER_AGENT = prevUa;
  }
});

test("rankSources uses custom role tokens when role does not match built-in categories", () => {
  const candidates = [
    {
      url: "https://example.org/culinary-guide",
      title: "What is a mobile kitchen for a community cooking course",
      snippet: "Setting up a community cooking course with a mobile kitchen."
    },
    {
      url: "https://example.org/relief-guide",
      title: "What is a mobile kitchen for disaster relief",
      snippet: "Field deployment guide for a disaster relief coordinator."
    }
  ];

  const reliefRanked = rankSources(candidates, {
    query: "what is a mobile kitchen",
    role: "disaster relief coordinator"
  });
  assert.equal(reliefRanked[0].result.url, "https://example.org/relief-guide");

  const cookingRanked = rankSources(candidates, {
    query: "what is a mobile kitchen",
    role: "local official setting up a community cooking course"
  });
  assert.equal(cookingRanked[0].result.url, "https://example.org/culinary-guide");
});
