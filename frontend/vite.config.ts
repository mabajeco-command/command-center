import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      src: "/src",
    },
  },
  server: {
    port: 8100,
    open: false,
    allowedHosts: ["spiteful-secludedly-amir.ngrok-free.dev"],
    proxy: {
      "/api": {
        target: "http://localhost:8101",
        changeOrigin: true,
      },
      "/health": {
        target: "http://localhost:8101",
        changeOrigin: true,
      },
    },
  },
});
