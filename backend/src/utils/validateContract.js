import { z } from "zod";
import { AppError } from "./errors.js";

export const OFFICIAL_CONTRACT = "agent-search/1";

const AccountSchema = z.object({
  username: z.string(),
  password: z.string(),
  login_url: z.string(),
  cookie: z.string()
}).optional();

const FreshnessSchema = z.union([
  z.null(),
  z.object({
    max_age_days: z.number().int().positive()
  }).strict()
]);

const FindRequestSchema = z.object({
  contract: z.literal(OFFICIAL_CONTRACT),
  query: z.string().trim().min(1, "query must be a non-empty string."),
  role: z.union([z.string(), z.null()]),
  freshness: FreshnessSchema,
  source: z.object({ search_url: z.string().min(1) }).optional(),
  account: AccountSchema
});

const InspectRequestSchema = z.object({
  contract: z.literal(OFFICIAL_CONTRACT),
  url: z.string().trim().min(1, "url must be a non-empty string."),
  query: z.string(),
  account: AccountSchema
});

const OpenRequestSchema = z.object({
  contract: z.literal(OFFICIAL_CONTRACT),
  url: z.string().trim().min(1, "url must be a non-empty string."),
  slice_id: z.string().trim().min(1, "slice_id must be a non-empty string.").max(200),
  account: AccountSchema
});

function assertValidUrlSyntax(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError("A valid HTTP or HTTPS URL is required.", 400, "unsupported");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new AppError("Only HTTP and HTTPS URLs are supported.", 400, "unsupported");
  }
  if (parsed.username || parsed.password) {
    throw new AppError("URLs containing credentials are not allowed.", 400, "blocked");
  }
}

function parseWithSchema(schema, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object.", 400, "unsupported");
  }
  if (body.contract !== OFFICIAL_CONTRACT) {
    throw new AppError(`Unsupported contract. Expected "${OFFICIAL_CONTRACT}".`, 400, "unsupported");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    const field = first?.path?.join(".") || "request";
    throw new AppError(`Invalid ${field}: ${first?.message || "validation failed."}`, 400, "unsupported");
  }
  return result.data;
}

export function validateFindRequest(body) {
  return parseWithSchema(FindRequestSchema, body);
}

export function validateInspectRequest(body) {
  const data = parseWithSchema(InspectRequestSchema, body);
  assertValidUrlSyntax(data.url);
  return data;
}

export function validateOpenRequest(body) {
  const data = parseWithSchema(OpenRequestSchema, body);
  assertValidUrlSyntax(data.url);
  return data;
}
