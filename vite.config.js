import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: { assetsDir: "assets", sourcemap: false },
  plugins: [VitePWA({
      registerType: "autoUpdate",
      cleanupOutdatedCaches: true,
      workbox: { clientsClaim: true, skipWaiting: true, navigateFallback: "/index.html" },
      manifest: false
  })]
});
