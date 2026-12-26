import { getEncoding } from "js-tiktoken";
import { AppError } from "../utils/errors.js";

export const TOKEN_ENCODING_NAME = "cl100k_base";

const encoding = getEncoding(TOKEN_ENCODING_NAME);

/**
 * Counts exact tokens for a string using js-tiktoken (cl100k_base).
 */
export function countTokens(text) {
  if (text === undefined || text === null || text === "") {
    return 0;
  }
  if (typeof text !== "string") {
    throw new AppError("Token counting requires a string input.", 400, "INVALID_TOKEN_INPUT");
  }
  return encoding.encode(text).length;
}

export function measureReduction(originalTokens, returnedTokens) {
  return originalTokens > 0
    ? ((originalTokens - returnedTokens) / originalTokens) * 100
    : 0;
}
