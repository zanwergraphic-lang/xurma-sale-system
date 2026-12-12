import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: { assetsDir: "assets", sourcemap: false, target: "esnext" },
  esbuild: { target: "esnext" },
  plugins: [VitePWA({
      registerType: "autoUpdate",
      cleanupOutdatedCaches: true,
      workbox: {
          cacheId: "xurma-sale-v3",
          globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,webmanifest}"],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: "/index.html",
          runtimeCaching: [
              {
                  urlPattern: /^https:\/\/[^.]+\.supabase\.co\/storage\/v1\/object\/public\/.*$/i,
                  handler: "StaleWhileRevalidate",
                  options: {
                      cacheName: "supabase-public-catalog",
                      cacheableResponse: { statuses: [0, 200] }
                  }
              }
          ]
      },
      manifest: false
  })]
});
