import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 1430 so it can run next to Folio (1420) and the sites' own dev servers. Tauri loads it in dev (src-tauri/tauri.conf.json).
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1430, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
});
