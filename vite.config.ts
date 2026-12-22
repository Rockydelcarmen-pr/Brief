import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 1430 so it can run next to Folio (1420) and the sites' own dev servers.
export default defineConfig({
  plugins: [react()],
  server: { port: 1430, strictPort: true, open: true },
});
