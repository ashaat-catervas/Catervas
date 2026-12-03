import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** The address alone opens the preview, so a link to the port shows it straight away. */
const openPreview: Plugin = {
  name: "open-preview",
  configurePreviewServer(server) {
    server.middlewares.use((request, response, next) => {
      if (request.url !== "/" && !request.url?.startsWith("/?")) return next();
      response.statusCode = 302;
      response.setHeader("Location", `/preview.html${request.url.slice(1)}`);
      response.end();
    });
  },
};

/*
 * Builds and serves the design preview (preview.html), with made-up data and no daemon behind it, so it has no
 * proxy. `pnpm --filter @catervas/web preview:home` builds it into dist-preview and serves it. The dashboard's own
 * build (vite.config.ts) never takes this page.
 */
export default defineConfig({
  plugins: [react(), tailwindcss(), openPreview],
  build: { outDir: "dist-preview", emptyOutDir: true, rollupOptions: { input: "preview.html" } },
  preview: { host: "127.0.0.1", port: Number(process.env.PORT) || 4173, strictPort: true },
});
