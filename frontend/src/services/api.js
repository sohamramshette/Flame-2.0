import axios from "axios";

const CONTRACT_VERSION = "agent-search/1";

const apiClient = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json"
  },
  timeout: 10000
});

const contractClient = axios.create({
  baseURL: "",
  headers: {
    "Content-Type": "application/json"
  },
  timeout: 20000
});

function formatApiError(error, fallbackMessage) {
  if (error.response) {
    const apiMessage =
      error.response.data?.error?.message ||
      error.response.data?.message ||
      `Request failed with status ${error.response.status}.`;
    const err = new Error(apiMessage);
    err.code = error.response.data?.error?.code || "http_error";
    err.status = error.response.status;
    return err;
  }
  if (error.code === "ECONNABORTED") {
    return new Error("Request timed out while waiting for the SmartSlice backend.");
  }
  if (error.request) {
    return new Error("Unable to reach the backend at 127.0.0.1:8787. Ensure the Express server is running.");
  }
  return new Error(error.message || fallbackMessage);
}

export async function checkBackendHealth() {
  const response = await apiClient.get("/health");
  return response.data;
}

export async function findSources({ query, role = null, freshness = null, sourceUrl = "" }) {
  const payload = {
    contract: CONTRACT_VERSION,
    query,
    role: role || null,
    freshness: freshness || null
  };

  if (sourceUrl && sourceUrl.trim()) {
    payload.source = { search_url: sourceUrl.trim() };
  }

  try {
    const response = await contractClient.post("/find", payload);
    return {
      results: Array.isArray(response.data?.results) ? response.data.results : []
    };
  } catch (error) {
    throw formatApiError(error, "Failed to search for sources.");
  }
}

export async function inspectPage({ url, query }) {
  try {
    const response = await contractClient.post("/inspect", {
      contract: CONTRACT_VERSION,
      url,
      query
    });
    return {
      outline: Array.isArray(response.data?.outline) ? response.data.outline : [],
      warnings: Array.isArray(response.data?.warnings) ? response.data.warnings : []
    };
  } catch (error) {
    throw formatApiError(error, "Failed to inspect the selected webpage.");
  }
}

export async function openSlice({ url, slice_id }) {
  try {
    const response = await contractClient.post("/open", {
      contract: CONTRACT_VERSION,
      url,
      slice_id
    });
    return {
      slice_id: response.data?.slice_id || slice_id,
      kind: response.data?.kind || "section",
      content: typeof response.data?.content === "string" ? response.data.content : "",
      date: response.data?.date ?? null,
      warnings: Array.isArray(response.data?.warnings) ? response.data.warnings : []
    };
  } catch (error) {
    throw formatApiError(error, "Failed to open the selected slice.");
  }
}
