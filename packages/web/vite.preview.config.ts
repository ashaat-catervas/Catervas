import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/*
 * Builds and serves the design preview (preview.html), with made-up data and no daemon behind it, so it has no
 * proxy. `pnpm --filter @catervas/web preview:home` builds it into dist-preview and serves it. The dashboard's own
 * build (vite.config.ts) never takes this page.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist-preview", emptyOutDir: true, rollupOptions: { input: "preview.html" } },
  preview: { host: "127.0.0.1", port: Number(process.env.PORT) || 4173, strictPort: true },
});
