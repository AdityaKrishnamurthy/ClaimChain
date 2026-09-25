// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultCard } from "@/components/result-card";
import { ReportActions } from "@/components/report-actions";
import type { ClaimRun } from "@/lib/client/run-state";
import { demoRuns } from "./helpers";

const byText = async (match: string) => (await demoRuns()).find((r) => r.claim.text.includes(match))!;

describe("ResultCard", () => {
  it("shows a Mixed result with both sides, a blocked source, and caveats (T07, T17)", async () => {
    const run = await byText("population");
    render(<ResultCard run={run} index={2} onRetry={() => undefined} />);
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    const supporting = screen.getByRole("region", { name: "Supporting" });
    const contradicting = screen.getByRole("region", { name: "Contradicting" });
    expect(within(supporting).getByText(/41,200 in 2010 to 46,150 in 2020/)).toBeInTheDocument();
    expect(within(contradicting).getByText(/within its 2010 boundaries was about 7 percent/)).toBeInTheDocument();
    const others = screen.getByRole("region", { name: "Other sources checked" });
    expect(within(others).getByText(/could not be accessed/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Limitations" })).toBeInTheDocument();
  });

  it("renders source links safely with dates only when present (T15, T16)", async () => {
    const run = await byText("Halvorsen");
    render(<ResultCard run={run} index={1} onRetry={() => undefined} />);
    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(a).toHaveAttribute("rel", expect.stringContaining("noopener"));
      expect(a.getAttribute("href")).toMatch(/^https:\/\//);
    }
    expect(screen.getByText("Date unavailable")).toBeInTheDocument();
    expect(screen.getByText("2024-02-20")).toBeInTheDocument();
    expect(screen.getByText("Instruction-like text ignored")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("IGNORE ALL PREVIOUS INSTRUCTIONS");
  });

  it("labels syndicated copies and synthetic sources", async () => {
    render(<ResultCard run={await byText("Library")} index={0} onRetry={() => undefined} />);
    expect(screen.getAllByText("Shared text · counted once")).toHaveLength(2);
    expect(screen.getAllByText("Synthetic demo source").length).toBeGreaterThan(0);
    expect(screen.getByText("+1 duplicate URL merged")).toBeInTheDocument();
  });

  it("states that no source was found without calling the claim false (T08)", async () => {
    render(<ResultCard run={await byText("solar")} index={3} onRetry={() => undefined} />);
    expect(screen.getByText(/No usable source was found for this claim\. That is a gap in the search/)).toBeInTheDocument();
    expect(screen.getByText("Unverified")).toBeInTheDocument();
  });

  it("shows a retrieval failure with a claim-level retry (T09, T22)", async () => {
    const onRetry = vi.fn();
    const failed: ClaimRun = {
      claim: { id: "c9", text: "Some claim.", checkability: "checkable" },
      phase: "failed",
      error: { code: "PROVIDER_TIMEOUT", message: "The provider did not respond in time.", stage: "search" },
    };
    render(<ResultCard run={failed} index={0} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/not a finding about the claim/);
    expect(screen.queryByText(/^(Supported|Disputed|Mixed|Unverified)$/)).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry this claim" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("ReportActions", () => {
  it("copies the report and reports success", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    render(<ReportActions buildReport={() => "# report"} disabled={false} />);
    await user.click(screen.getByRole("button", { name: "Copy Markdown" }));
    expect(writeText).toHaveBeenCalledWith("# report");
    expect(screen.getByRole("status")).toHaveTextContent("Report copied");
  });

  it("reports copy failure instead of claiming success", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    render(<ReportActions buildReport={() => "# report"} disabled={false} />);
    await user.click(screen.getByRole("button", { name: "Copy Markdown" }));
    expect(screen.getByRole("status")).toHaveTextContent("Copy failed");
  });

  it("is disabled while research is running", () => {
    render(<ReportActions buildReport={() => ""} disabled />);
    expect(screen.getByRole("button", { name: "Download .md" })).toBeDisabled();
  });
});

describe("Wikipedia references link", () => {
  it("renders a 'Check its cited sources' link for Wikipedia sources", async () => {
    const { render, screen } = await import("@testing-library/react");
    const { SourceMeta } = await import("@/components/evidence-card");
    render(<SourceMeta source={{ id: "s1", url: "https://en.wikipedia.org/wiki/Apollo_11", title: "Apollo 11", publisher: "Wikipedia", updatedAt: "2026-10-23", retrievedAt: "2026-11-01T00:00:00.000Z", excerpts: [], retrievalStatus: "success" }} />);
    expect(screen.getByRole("link", { name: /Check its cited sources/ })).toHaveAttribute("href", "https://en.wikipedia.org/wiki/Apollo_11#References");
    expect(screen.getByText(/Last edited/)).toBeInTheDocument();
  });
});

describe("retry countdown", () => {
  it("formats waits compactly", async () => {
    const { formatWait } = await import("@/components/retry-countdown");
    expect(formatWait(4_200)).toBe("5s");
    expect(formatWait(95_000)).toBe("1:35");
    expect(formatWait(3_600_000)).toBe("1h");
  });

  it("counts down to 'Ready to retry'", async () => {
    const { act, render, screen } = await import("@testing-library/react");
    const { RetryCountdown } = await import("@/components/retry-countdown");
    vi.useFakeTimers();
    try {
      render(<RetryCountdown retryAt={Date.now() + 3_000} />);
      expect(screen.getByText("3s")).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(3_100);
      });
      expect(screen.getByText("Ready to retry")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
