import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "",
  headers: { "Content-Type": "application/json" },
  timeout: 30000
});

function getErrorMessage(error) {
  return error.response?.data?.error?.message || error.message || "The request failed.";
}

async function post(path, payload) {
  try {
    const { data } = await client.post(path, payload);
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error), { cause: error });
  }
}

export const findPages = (payload) => post("/find", payload);
export const inspectPage = (payload) => post("/inspect", payload);
export const openSlice = (payload) => post("/open", payload);