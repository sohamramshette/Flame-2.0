import axios from "axios";

const OFFICIAL_CONTRACT = "agent-search/1";

const healthClient = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json"
  },
  timeout: 10000
});

const contractClient = axios.create({
  baseURL: "/",
  headers: {
    "Content-Type": "application/json"
  },
  timeout: 15000
});

/**
 * Normalizes Axios / backend contract errors into { code, message }.
 */
export function normalizeApiError(error) {
  if (error?.response?.data?.error && typeof error.response.data.error === "object") {
    const apiError = error.response.data.error;
    return {
      code: String(apiError.code || "internal"),
      message: String(apiError.message || "Request failed.")
    };
  }

  if (error?.response) {
    return {
      code: "internal",
      message:
        error.response.data?.message ||
        `Server responded with HTTP ${error.response.status}.`
    };
  }

  if (error?.code === "ECONNABORTED") {
    return {
      code: "timeout",
      message: "The request timed out. Ensure the target page is reachable and try again."
    };
  }

  if (error?.request) {
    return {
      code: "network",
      message:
        "Unable to reach the backend on port 8787. Start the Express server and try again."
    };
  }

  return {
    code: "client",
    message: error?.message || "An unexpected error occurred."
  };
}

export async function checkBackendHealth() {
  try {
    const response = await healthClient.get("/health");
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function findSources({ query, role = null, freshness = null, searchUrl = "" }) {
  const trimmedQuery = String(query || "").trim();
  const payload = {
    contract: OFFICIAL_CONTRACT,
    query: trimmedQuery,
    role: role && String(role).trim() ? String(role).trim() : null,
    freshness:
      freshness && Number.isInteger(freshness.max_age_days) && freshness.max_age_days > 0
        ? { max_age_days: freshness.max_age_days }
        : null
  };

  const trimmedSearchUrl = String(searchUrl || "").trim();
  if (trimmedSearchUrl) {
    payload.source = { search_url: trimmedSearchUrl };
  }

  try {
    const response = await contractClient.post("/find", payload);
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function inspectPage({ url, query }) {
  const payload = {
    contract: OFFICIAL_CONTRACT,
    url: String(url || "").trim(),
    query: String(query || "")
  };

  try {
    const response = await contractClient.post("/inspect", payload);
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function openSlice({ url, slice_id }) {
  const payload = {
    contract: OFFICIAL_CONTRACT,
    url: String(url || "").trim(),
    slice_id: String(slice_id || "").trim()
  };

  try {
    const response = await contractClient.post("/open", payload);
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
