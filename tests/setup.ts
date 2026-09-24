import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

// Testing Library only auto-cleans when test globals are enabled.
afterEach(async () => {
  if (typeof document === "undefined") return;
  const { cleanup } = await import("@testing-library/react");
  cleanup();
});

// Route tests give each scenario its own client via x-forwarded-for, as a trusted proxy would.
process.env.CLAIMCHAIN_TRUST_PROXY = "1";
