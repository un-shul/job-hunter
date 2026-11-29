import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiPort = Number(process.env.JOBHUNTER_PORT ?? 4870);
const webPort = Number(process.env.JOBHUNTER_WEB_DEV_PORT ?? 5173);

export default defineConfig({
  plugins: [react()],
  server: {
    // Loopback only. The proxy keeps the UI and the API on one origin, so no CORS is ever needed (ADR 0007).
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: {
      "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
    },
  },
  preview: { host: "127.0.0.1" },
});
