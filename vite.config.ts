import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const appVersion: string = JSON.parse(readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8")).version;

export default defineConfig({
  clearScreen: false,
  define: {
    // `tauri build` runs the web build with TAURI_ENV_PLATFORM set: the desktop app needs no demo data
    __LK_DEMO__: JSON.stringify(!process.env.TAURI_ENV_PLATFORM),
    // the app version (tauri.conf.json), for the browser preview of the setup window
    __LK_VERSION__: JSON.stringify(appVersion),
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    rollupOptions: {
      // the app, and its own setup window (the same exe opens it when run as the installer)
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        setup: fileURLToPath(new URL("./setup.html", import.meta.url)),
      },
    },
  },
});
