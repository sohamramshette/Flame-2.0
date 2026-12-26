import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/find": "http://localhost:8000",
      "/inspect": "http://localhost:8000",
      "/open": "http://localhost:8000",
      "/health": "http://localhost:8000"
    }
  }
});
