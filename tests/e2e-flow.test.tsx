// @vitest-environment jsdom
/**
 * End-to-end UI flow through the real route handlers: the app's fetch calls
 * are dispatched straight into app/api/* — no network, no live providers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_ARTICLE } from "@/lib/demo/fixtures";
import { resetGroqBudget } from "@/lib/providers/groq";
import { ClaimChainApp } from "@/components/claimchain-app";
import { POST as extract } from "@/app/api/claims/extract/route";
import { POST as search } from "@/app/api/research/search/route";
import { POST as assess } from "@/app/api/claims/assess/route";

const ROUTES: Record<string, (r: Request) => Promise<Response>> = {
  "/api/claims/extract": extract,
  "/api/research/search": search,
  "/api/claims/assess": assess,
};

let requests: { url: string; body: unknown }[] = [];

beforeEach(() => {
  requests = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    requests.push({ url, body: JSON.parse(String(init.body)) });
    if (url === "https://api.groq.com/openai/v1/chat/completions") {
      return Response.json({ choices: [{ message: { content: JSON.stringify({
        claims: [{ text: "Riverton opened its library in March 2023.", checkability: "checkable" }],
      }) } }] });
    }
    return ROUTES[url](new Request(`http://localhost${url}`, init));
  });
});
afterEach(() => {
  resetGroqBudget();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("offers the offline demo after spending the one-call AI budget", async () => {
  vi.stubEnv("CLAIMCHAIN_SEARCH_PROVIDER", "wikipedia");
  vi.stubEnv("CLAIMCHAIN_LLM_PROVIDER", "groq");
  vi.stubEnv("CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR", "1");
  vi.stubEnv("GROQ_API_KEY", "test-key");
  const user = userEvent.setup();
  const live = render(<ClaimChainApp mode="live" />);
  const text = screen.getByRole("textbox", { name: "Text to analyze" });
  await user.click(text);
  await user.paste(DEMO_ARTICLE);
  await user.click(screen.getByRole("button", { name: "Extract claims" }));
  await screen.findByRole("heading", { name: "Review the extracted claims" });
  await user.click(screen.getByRole("button", { name: /edit text/i }));
  await user.click(screen.getByRole("button", { name: "Extract claims" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/used its hourly AI research budget/);
  expect(screen.getByRole("link", { name: /try the synthetic demo article/i })).toHaveAttribute("href", "/?demo=1");

  live.unmount();
  render(<ClaimChainApp mode="mock" demo />);
  await user.click(screen.getByRole("button", { name: "Load synthetic demo article" }));
  await user.click(screen.getByRole("button", { name: "Extract claims" }));
  await screen.findByRole("heading", { name: "Review the extracted claims" });
  await user.click(screen.getByRole("button", { name: /Research 4 selected claims/ }));
  await screen.findByRole("heading", { name: "Evidence report" }, { timeout: 5_000 });
  expect(within(card(/Halvorsen Bridge/)).getByText("Disputed")).toBeInTheDocument();
  expect(requests.filter(({ url }) => url.startsWith("https://"))).toHaveLength(1);
});

const card = (claimText: RegExp) => screen.getByRole("heading", { name: claimText }).closest("article") as HTMLElement;

describe("ClaimChain end-to-end (demo mode)", () => {
  it("paste -> extract -> edit/select -> research -> four outcomes -> export (T05–T08, T18, T19, T20)", async () => {
    const user = userEvent.setup();
    render(<ClaimChainApp mode="mock" />);

    // 1. Input: empty submit is rejected without calling the server (T01).
    await user.click(screen.getByRole("button", { name: "Extract claims" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Paste some text/);
    expect(requests).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Load synthetic demo article" }));
    await user.click(screen.getByRole("button", { name: "Extract claims" }));

    // 2. Review: six claims, opinion + prediction unselected.
    await screen.findByRole("heading", { name: "Review the extracted claims" });
    expect(screen.getByLabelText("Research claim 5")).not.toBeChecked();
    expect(screen.getByLabelText("Research claim 6")).not.toBeChecked();

    // Edit claim 1; research must use the edited text (T18).
    await user.click(screen.getByRole("button", { name: "Edit claim 1" }));
    const box = screen.getByLabelText("Claim 1 text");
    await user.clear(box);
    await user.type(box, "The East Branch Library in Riverton opened in March 2023.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: /Research 4 selected claims/ }));

    // 3. Results.
    await screen.findByRole("heading", { name: "Evidence report" }, { timeout: 5_000 });
    const searched = requests.filter((r) => r.url === "/api/research/search").map((r) => (r.body as { claim: { text: string } }).claim.text);
    expect(searched).toContain("The East Branch Library in Riverton opened in March 2023.");
    expect(searched).toHaveLength(4);

    expect(within(card(/East Branch Library in Riverton/)).getByText("Supported")).toBeInTheDocument();
    expect(within(card(/Halvorsen Bridge/)).getByText("Disputed")).toBeInTheDocument();
    expect(within(card(/population grew/)).getByText("Mixed")).toBeInTheDocument();
    expect(within(card(/solar panels/)).getByText("Unverified")).toBeInTheDocument();
    expect(screen.getByText(/every source below is a synthetic fixture/)).toBeInTheDocument();

    // Actual mock evidence is displayed verbatim.
    expect(screen.getByText(/Final costs for the Halvorsen Bridge renovation totaled \$14\.2 million/)).toBeInTheDocument();

    // 4. Export (T19).
    await user.click(screen.getByRole("button", { name: "Copy Markdown" }));
    expect(screen.getByRole("status")).toHaveTextContent("Report copied");
    const md = await navigator.clipboard.readText();
    for (const s of ["Supported", "Disputed", "Mixed", "Unverified"]) expect(md).toContain(`**Status:** ${s}`);
    expect(md).toContain("https://auditor.riverton-demo.example/reports/2024-halvorsen-bridge");
    expect(md).toContain("Unverified does not mean false");
    expect(md).toContain("## Claim 1: The East Branch Library in Riverton opened in March 2023.");
  });

  it("rate limit -> claims not assessed -> retry one claim only (T21, T22)", async () => {
    const user = userEvent.setup();
    render(<ClaimChainApp mode="mock" />);
    await user.click(screen.getByRole("button", { name: "Load synthetic demo article" }));
    await user.click(screen.getByRole("button", { name: "Extract claims" }));
    await screen.findByRole("heading", { name: "Review the extracted claims" });

    await user.click(screen.getByText(/Demo controls/));
    await user.selectOptions(screen.getByLabelText("Next research run:"), "rate_limit");
    await user.click(screen.getByRole("button", { name: /Research 4 selected claims/ }));

    await screen.findByRole("heading", { name: "Evidence report" }, { timeout: 5_000 });
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(4);
    for (const a of alerts) expect(a).toHaveTextContent(/not a finding about the claim/);
    for (const status of ["Supported", "Disputed", "Mixed", "Unverified"]) {
      expect(within(card(/Halvorsen Bridge/)).queryByText(status)).not.toBeInTheDocument();
    }
    // No assessment calls were made for failed retrieval.
    expect(requests.filter((r) => r.url === "/api/claims/assess")).toHaveLength(0);

    const before = requests.length;
    const bridge = card(/Halvorsen Bridge/);
    await user.click(within(bridge).getByRole("button", { name: "Retry this claim" }));
    await waitFor(() => expect(within(card(/Halvorsen Bridge/)).getByText("Disputed")).toBeInTheDocument());

    const retried = requests.slice(before);
    expect(retried.map((r) => r.url)).toEqual(["/api/research/search", "/api/claims/assess"]);
    expect((retried[0].body as { simulate: string }).simulate).toBe("none");
    expect(screen.getAllByRole("alert")).toHaveLength(3); // others untouched
  });

  it("partial search failure still yields usable, clearly labelled results (T17)", async () => {
    const user = userEvent.setup();
    render(<ClaimChainApp mode="mock" />);
    await user.click(screen.getByRole("button", { name: "Load synthetic demo article" }));
    await user.click(screen.getByRole("button", { name: "Extract claims" }));
    await screen.findByRole("heading", { name: "Review the extracted claims" });
    await user.click(screen.getByText(/Demo controls/));
    await user.selectOptions(screen.getByLabelText("Next research run:"), "partial");
    await user.click(screen.getByRole("button", { name: /Research 4 selected claims/ }));

    await screen.findByRole("heading", { name: "Evidence report" }, { timeout: 5_000 });
    expect(screen.getAllByText(/Partial results\./)).toHaveLength(4);
    expect(screen.getAllByText(/1 search query of \d failed/).length).toBeGreaterThan(0);
  });
});

describe("Check one claim", () => {
  it("researches a typed claim directly, skipping extraction and review", async () => {
    const user = userEvent.setup();
    render(<ClaimChainApp mode="mock" />);
    const box = screen.getByRole("textbox", { name: "Or check one claim" });

    await user.type(box, "Hi");
    await user.click(screen.getByRole("button", { name: "Check this claim" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/complete claim/);
    expect(requests).toHaveLength(0);

    await user.clear(box);
    await user.type(box, "The Halvorsen Bridge renovation was completed under budget.");
    await user.click(screen.getByRole("button", { name: "Check this claim" }));

    await screen.findByRole("heading", { name: "Evidence report" }, { timeout: 5_000 });
    await waitFor(() => expect(within(card(/Halvorsen Bridge/)).getByText("Disputed")).toBeInTheDocument());
    expect(requests.map((r) => r.url)).toEqual(["/api/research/search", "/api/claims/assess"]);
  });
});
