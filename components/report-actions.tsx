"use client";

import { useState } from "react";

type ExportState = { kind: "idle" } | { kind: "ok"; message: string } | { kind: "error"; message: string };

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for browsers/contexts without the async clipboard API.
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  if (!ok) throw new Error("copy failed");
}

export function ReportActions({ buildReport, disabled }: { buildReport: () => string; disabled: boolean }) {
  const [state, setState] = useState<ExportState>({ kind: "idle" });

  async function handleCopy() {
    try {
      await copyText(buildReport());
      setState({ kind: "ok", message: "Report copied to clipboard as Markdown." });
    } catch {
      setState({ kind: "error", message: "Copy failed. Use “Download .md” instead." });
    }
  }

  function handleDownload() {
    try {
      const blob = new Blob([buildReport()], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `claimchain-report-${new Date().toISOString().slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setState({ kind: "ok", message: "Report downloaded." });
    } catch {
      setState({ kind: "error", message: "Download failed. Try “Copy Markdown” instead." });
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCopy}
          disabled={disabled}
          className="rounded-xl border border-border-strong bg-surface px-5 py-2.5 text-base font-semibold shadow-card hover:bg-surface-muted disabled:opacity-50"
        >
          Copy Markdown
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={disabled}
          className="rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-white shadow-card hover:bg-accent-strong disabled:opacity-50 dark:text-background"
        >
          Download .md
        </button>
      </div>
      <p role="status" aria-live="polite" className={`min-h-5 text-sm ${state.kind === "error" ? "text-disputed" : "text-supported"}`}>
        {state.kind !== "idle" ? state.message : disabled ? <span className="text-subtle">Export is available when research finishes.</span> : ""}
      </p>
    </div>
  );
}
