import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { port: 5180, host: true },
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: {
        main: "index.html",
        dashboard: "dashboard.html",
      },
    },
  },
});
