import { defineConfig } from "vite";

export default defineConfig({
  build: {
    license: { fileName: "THIRD-PARTY.md" },
    rollupOptions: {
      output: {
        // Keep the canvas engine and UI runtime cacheable across editor changes.
        manualChunks(id) {
          // The lazy video library has circular imports across codecs and containers.
          if (id.includes("/node_modules/mediabunny/")) return "media";
          if (id.includes("/node_modules/fabric/")) return "canvas";
          if (
            /\/node_modules\/(react|react-dom|scheduler|lucide-react)\//.test(
              id,
            )
          )
            return "ui";
        },
      },
    },
  },
});
