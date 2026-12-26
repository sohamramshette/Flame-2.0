const OFFICIAL_ERROR_CODES = new Set(["unsupported", "blocked", "not_found", "internal"]);

function mapToContractError(err) {
  const code = err?.code;
  if (OFFICIAL_ERROR_CODES.has(code)) {
    return {
      statusCode: err.statusCode || 400,
      code,
      message: err.message || "Request failed."
    };
  }

  switch (code) {
    case "INVALID_URL":
    case "UNSUPPORTED_CONTENT_TYPE":
      return {
        statusCode: err.statusCode || 400,
        code: "unsupported",
        message: err.message || "Unsupported request or content type."
      };
    case "BLOCKED_DESTINATION":
    case "BLOCKED_HOST":
    case "BLOCKED_ADDRESS":
      return {
        statusCode: 400,
        code: "blocked",
        message: err.message || "Destination is blocked."
      };
    case "SLICE_NOT_FOUND":
    case "NO_READABLE_CONTENT":
    case "EMPTY_PAGE_CONTENT":
      return {
        statusCode: err.statusCode || 404,
        code: "not_found",
        message: err.message || "Requested content was not found."
      };
    default:
      return {
        statusCode: err?.statusCode && err.statusCode >= 400 ? err.statusCode : 500,
        code: "internal",
        message: err?.message || "An internal server error occurred."
      };
  }
}

export function notFoundHandler(_req, res) {
  res.status(404).json({
    error: {
      code: "not_found",
      message: "Route not found."
    }
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({
      error: {
        code: "unsupported",
        message: "Request body must contain valid JSON."
      }
    });
    return;
  }

  if (err?.type === "entity.too.large") {
    res.status(413).json({
      error: {
        code: "unsupported",
        message: "Request body exceeds the allowed size limit."
      }
    });
    return;
  }

  const mapped = mapToContractError(err);
  if (mapped.statusCode >= 500) {
    console.error(err?.message || err);
  }

  res.status(mapped.statusCode).json({
    error: {
      code: mapped.code,
      message: mapped.message
    }
  });
}
