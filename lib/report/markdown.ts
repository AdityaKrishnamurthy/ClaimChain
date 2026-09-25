import { referencesUrl } from "@/lib/research/references";
import type { ClaimRun } from "@/lib/client/run-state";
import type { Source, Stance } from "@/lib/schemas/source";

/** Escapes untrusted text so it renders literally in Markdown. */
export function escapeMd(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/([\\`*_{}\[\]()#+!|<>~])/g, "\\$1")
    .replace(/^(\s*)-/, "$1\\-")
    .trim();
}

/** Only http(s) links are emitted; anything else becomes plain text. */
export function mdLink(title: string, url: string): string {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return escapeMd(title);
    // encodeURIComponent leaves parentheses alone, and ")" would end the link.
    const ENCODE: Record<string, string> = { "(": "%28", ")": "%29", "<": "%3C", ">": "%3E", " ": "%20" };
    const safe = u.toString().replace(/[()<> ]/g, (c) => ENCODE[c]);
    return `[${escapeMd(title)}](${safe})`;
  } catch {
    return escapeMd(title);
  }
}

const RETRIEVAL_LABEL: Record<Source["retrievalStatus"], string> = {
  success: "full page",
  snippet_only: "search snippet only",
  blocked: "inaccessible",
  error: "retrieval error",
};

const STANCE_HEADING: Record<Stance, string> = {
  supports: "Supporting evidence",
  contradicts: "Contradicting evidence",
  contextual: "Context",
  unclear: "Unclear relevance",
};

function sourceLine(s: Source): string {
  const parts = [mdLink(s.title, s.url)];
  if (s.publisher) parts.push(escapeMd(s.publisher));
  parts.push(s.publishedAt ? s.publishedAt : s.updatedAt ? `last edited ${s.updatedAt}` : "date unavailable");
  parts.push(RETRIEVAL_LABEL[s.retrievalStatus]);
  if (s.independence === "syndicated") parts.push("shares text with another source");
  if (s.isDemoFixture) parts.push("SYNTHETIC DEMO FIXTURE");
  const refs = referencesUrl(s);
  if (refs) parts.push(mdLink("cited sources", refs));
  return parts.join(" · ");
}

function claimSection(run: ClaimRun, n: number): string {
  const lines: string[] = [`## Claim ${n}: ${escapeMd(run.claim.text)}`, ""];
  const { assessment } = run;
  const sources = run.sources ?? run.search?.sources ?? [];

  if (!assessment) {
    const reason = run.error?.message ?? "Research did not complete.";
    lines.push(`**Status:** Not assessed — ${escapeMd(reason)} This is a retrieval/processing failure, not a finding about the claim.`, "");
  } else {
    lines.push(
      `**Status:** ${assessment.status} (based on the sources reviewed)`,
      `**Evidence sufficiency:** ${assessment.evidenceSufficiency} (describes the evidence, not the probability the claim is true)`,
      ...(assessment.needsMoreResearch ? ["**Needs more research:** yes"] : []),
      "",
      `**Assessment (generated from the excerpts below):** ${escapeMd(assessment.summary)}`,
      "",
    );

    const byStance: Record<Stance, string[]> = { supports: [], contradicts: [], contextual: [], unclear: [] };
    for (const s of sources) {
      for (const e of s.excerpts) {
        const note = assessment.evidenceNotes[e.id];
        if (!note) continue;
        byStance[note.stance].push(
          [
            `> "${escapeMd(e.text)}"`,
            `>`,
            `> — ${sourceLine(s)}${e.origin === "provider_snippet" ? " · excerpt from snippet" : ""}`,
            ...(note.rationale ? [`>`, `> _Interpretation:_ ${escapeMd(note.rationale)}`] : []),
          ].join("\n"),
        );
      }
    }
    for (const stance of ["supports", "contradicts", "contextual", "unclear"] as const) {
      if (byStance[stance].length === 0) continue;
      lines.push(`### ${STANCE_HEADING[stance]}`, "", byStance[stance].join("\n\n"), "");
    }
  }

  const noExcerpt = sources.filter((s) => s.excerpts.length === 0 || !assessment);
  if (noExcerpt.length > 0) {
    lines.push(assessment ? "### Other sources checked (no excerpt used)" : "### Sources retrieved", "");
    for (const s of noExcerpt) lines.push(`- ${sourceLine(s)}${s.retrievalNote ? ` — ${escapeMd(s.retrievalNote)}` : ""}`);
    lines.push("");
  }
  if (sources.length === 0 && assessment) lines.push("_No usable source was found for this claim._", "");

  if (assessment && assessment.limitations.length > 0) {
    lines.push("### Limitations", "", ...assessment.limitations.map((l) => `- ${escapeMd(l)}`), "");
  }
  if (run.search && run.search.failures.length > 0) {
    lines.push(
      "### Failed searches",
      "",
      ...run.search.failures.map((f) => `- \`${f.code}\`: ${escapeMd(f.query)}`),
      "",
    );
  }
  if (run.search) {
    lines.push("<details><summary>Search queries used</summary>", "", ...run.search.queries.map((q) => `- ${escapeMd(q)}`), "", "</details>", "");
  }
  return lines.join("\n");
}

export interface ReportOptions {
  mode: string;
  generatedAt: Date;
}

export function buildMarkdownReport(runs: ClaimRun[], { mode, generatedAt }: ReportOptions): string {
  const header = [
    "# ClaimChain report",
    "",
    `Generated ${generatedAt.toISOString().replace("T", " ").slice(0, 16)} UTC`,
    "",
    ...(mode === "mock"
      ? [
          "> **Demo mode.** Every source in this report is a SYNTHETIC FIXTURE about a fictional town. No real web search or AI model was used. Links use the reserved `.example` domain and do not resolve.",
          "",
        ]
      : []),
    "> ClaimChain is a research aid, not an authority. Statuses describe the sources reviewed — they are not proof of truth or falsity. **Unverified does not mean false.** Search coverage is not exhaustive and source quality varies.",
    "",
    "| # | Claim | Status | Evidence sufficiency |",
    "|---|---|---|---|",
    ...runs.map(
      (r, i) =>
        `| ${i + 1} | ${escapeMd(r.claim.text)} | ${r.assessment?.status ?? "Not assessed"} | ${r.assessment?.evidenceSufficiency ?? "—"} |`,
    ),
    "",
  ];
  return [...header, ...runs.map((r, i) => claimSection(r, i + 1))].join("\n").trimEnd() + "\n";
}
