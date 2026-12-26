import axios from "axios";

const apiClient = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json"
  },
  timeout: 10000
});

export async function checkBackendHealth() {
  const response = await apiClient.get("/health");
  return response.data;
}
