import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const BACKEND_TARGET = "http://127.0.0.1:8787";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: BACKEND_TARGET,
        changeOrigin: true
      },
      "/find": {
        target: BACKEND_TARGET,
        changeOrigin: true
      },
      "/inspect": {
        target: BACKEND_TARGET,
        changeOrigin: true
      },
      "/open": {
        target: BACKEND_TARGET,
        changeOrigin: true
      }
    }
  }
});
