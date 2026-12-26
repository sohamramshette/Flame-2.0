export const RANKING_FIXTURE_SLICES = [
  {
    sliceId: "slice-doc-intro",
    heading: "Introduction",
    headingPath: ["SmartSlice Docs", "Introduction"],
    type: "section",
    content: "SmartSlice helps AI agents extract relevant sections from webpages cleanly.",
    blocks: [{ type: "paragraph", text: "SmartSlice helps AI agents extract relevant sections from webpages cleanly." }],
    position: 1
  },
  {
    sliceId: "slice-doc-config",
    heading: "Configuration",
    headingPath: ["SmartSlice Docs", "Configuration"],
    type: "section",
    content: "Use FETCH_TIMEOUT_MS to control the network timeout in milliseconds. Default is 10000.",
    blocks: [{ type: "paragraph", text: "Use FETCH_TIMEOUT_MS to control the network timeout in milliseconds. Default is 10000." }],
    position: 2
  },
  {
    sliceId: "slice-fin-balance",
    heading: "Consolidated Balance Sheets",
    headingPath: ["FY2023 Form 10-K", "Consolidated Balance Sheets"],
    type: "table",
    content: "| Line Item | 2023 ($ millions) | 2022 ($ millions) |\n| --- | --- | --- |\n| Goodwill | 67,886 | 67,524 |\n| Total assets | 411,976 | 364,840 |",
    blocks: [
      {
        type: "table",
        caption: "Consolidated Balance Sheets",
        headers: ["Line Item", "2023 ($ millions)", "2022 ($ millions)"],
        rows: [
          ["Goodwill", "67,886", "67,524"],
          ["Total assets", "411,976", "364,840"]
        ]
      }
    ],
    position: 3
  },
  {
    sliceId: "slice-legal-liability",
    heading: "Limitation of Liability",
    headingPath: ["Terms of Service", "Limitation of Liability"],
    type: "section",
    content: '> "IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY."',
    blocks: [{ type: "quote", text: '"IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY."' }],
    position: 4
  },
  {
    sliceId: "slice-release-v241",
    heading: "Release Notes v2.4.1",
    headingPath: ["Changelog", "Release Notes v2.4.1"],
    type: "section",
    content: "Release v2.4.1 on 2025-02-14 patches CVE-2025-12345 in the HTTP header parser for model-X100.",
    blocks: [{ type: "paragraph", text: "Release v2.4.1 on 2025-02-14 patches CVE-2025-12345 in the HTTP header parser for model-X100." }],
    position: 5
  },
  {
    sliceId: "slice-recall-battery",
    heading: "Product Recall Notice",
    headingPath: ["Safety Alerts", "Product Recall Notice"],
    type: "section",
    content: "Voluntary recall of AeroPack Pro 2024 lithium battery packs due to overheating risk during fast charging.",
    blocks: [{ type: "paragraph", text: "Voluntary recall of AeroPack Pro 2024 lithium battery packs due to overheating risk during fast charging." }],
    position: 6
  },
  {
    sliceId: "slice-forum-dns",
    heading: "DNS Rebinding Prevention",
    headingPath: ["Community Forum", "DNS Rebinding Prevention"],
    type: "section",
    content: "Pin the validated IP address inside a custom http.Agent lookup callback and preserve servername for TLS.",
    blocks: [{ type: "paragraph", text: "Pin the validated IP address inside a custom http.Agent lookup callback and preserve servername for TLS." }],
    position: 7
  },
  {
    sliceId: "slice-auth-oauth",
    heading: "Authentication",
    headingPath: ["API Guide", "Authentication"],
    type: "section",
    content: "OAuth2 bearer tokens expire after 3600 seconds and require refresh token rotation.",
    blocks: [{ type: "paragraph", text: "OAuth2 bearer tokens expire after 3600 seconds and require refresh token rotation." }],
    position: 8
  },
  {
    sliceId: "slice-auth-hmac",
    heading: "Authentication",
    headingPath: ["Webhook Guide", "Authentication"],
    type: "section",
    content: "Webhook payloads are signed with HMAC-SHA256 in the X-Signature-256 header per RFC 9110.",
    blocks: [{ type: "paragraph", text: "Webhook payloads are signed with HMAC-SHA256 in the X-Signature-256 header per RFC 9110." }],
    position: 9
  },
  {
    sliceId: "slice-i18n-cafe",
    heading: "Multilingual Notes",
    headingPath: ["Appendix", "Multilingual Notes"],
    type: "section",
    content: "Résumé des spécifications: café, naïve, Zürich, and 日本語テスト support.",
    blocks: [{ type: "paragraph", text: "Résumé des spécifications: café, naïve, Zürich, and 日本語テスト support." }],
    position: 10
  }
];

export const RANKING_EVAL_CASES = [
  { query: "Which configuration option controls the network timeout?", expectedId: "slice-doc-config" },
  { query: "What is FETCH_TIMEOUT_MS default value?", expectedId: "slice-doc-config" },
  { query: "What was goodwill in 2023 on Consolidated Balance Sheets?", expectedId: "slice-fin-balance" },
  { query: "Total assets 2022 millions", expectedId: "slice-fin-balance" },
  { query: "Limitation of liability claim damages", expectedId: "slice-legal-liability" },
  { query: "Which release patched CVE-2025-12345?", expectedId: "slice-release-v241" },
  { query: "v2.4.1 model-X100 HTTP header parser", expectedId: "slice-release-v241" },
  { query: "2025-02-14 release notes", expectedId: "slice-release-v241" },
  { query: "AeroPack Pro 2024 lithium battery recall", expectedId: "slice-recall-battery" },
  { query: "overheating risk during fast charging", expectedId: "slice-recall-battery" },
  { query: "prevent DNS rebinding with http.Agent lookup", expectedId: "slice-forum-dns" },
  { query: "preserve servername for TLS", expectedId: "slice-forum-dns" },
  { query: "OAuth2 bearer tokens expire refresh rotation", expectedId: "slice-auth-oauth" },
  { query: "HMAC-SHA256 X-Signature-256 webhook", expectedId: "slice-auth-hmac" },
  { query: "RFC 9110 webhook signature", expectedId: "slice-auth-hmac" },
  { query: "Zürich café résumé", expectedId: "slice-i18n-cafe" },
  { query: "日本語テスト specification", expectedId: "slice-i18n-cafe" },
  { query: "SmartSlice extract relevant sections introduction", expectedId: "slice-doc-intro" }
];
