import { defineConfig, loadEnv } from "vite";
import { fileURLToPath } from "node:url";

/** Opt-in live checks: loads .env.local and calls Wikipedia and Groq for real. */
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
  return {
    resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
    test: { environment: "node", include: ["tests/live/**/*.test.ts"], testTimeout: 120_000 },
  };
});
