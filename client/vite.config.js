// Vite config for the SupplySphere frontend. In development the
// /api prefix is proxied to the Express backend on port 5000, so the
// frontend can call the API with relative paths. In production the
// built files are served by Nginx and /api is proxied to the backend
// (see nginx/ss.labthrust.com.conf).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
