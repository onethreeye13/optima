import { defineConfig } from "vite";
export default defineConfig(({ mode }) => {
  const pages = mode === "pages";
  return {
    base: pages ? "/optima/" : "/",
    publicDir: pages ? ".pages" : "public",
    server: { proxy: { "/api": "http://127.0.0.1:8000" } },
    worker: { format: "es" },
    build: {
      chunkSizeWarningLimit: 850,
      outDir: pages ? "pages-dist" : "dist",
    },
  };
});
