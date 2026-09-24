import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    // Live-provider checks hit real APIs; run them explicitly with `npm run test:live`.
    exclude: ["tests/live/**", "node_modules/**"],
    setupFiles: ["tests/setup.ts"],
  },
});
