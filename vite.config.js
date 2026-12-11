import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: { assetsDir: "assets", sourcemap: false },
  plugins: [
    {
      name: "xurma-legacy-asset-paths",
      transformIndexHtml(html) {
        return html.replace(/(src|href)="(background\.jpg|logo[2456]\.png)"/g, '$1="/assets/$2"');
      }
    },
    VitePWA({
      registerType: "autoUpdate",
      cleanupOutdatedCaches: true,
      workbox: { clientsClaim: true, skipWaiting: true, navigateFallback: "/index.html" },
      manifest: false
    })
  ]
});
