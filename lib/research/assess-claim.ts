import { LIMITS } from "@/lib/config";
import { ProviderError } from "@/lib/providers/errors";
import type { AssessorInput, ClaimAssessorModel, EvidenceItem } from "@/lib/providers/llm";
import {
  type Assessment,
  AssessmentSchema,
  type AssessorOutput,
  AssessorOutputSchema,
  type Status,
  type Sufficiency,
} from "@/lib/schemas/assessment";
import type { SearchFailure } from "@/lib/schemas/api";
import type { Claim } from "@/lib/schemas/claim";
import type { Source, Stance } from "@/lib/schemas/source";
import { withRetry, withTimeout } from "@/lib/util/async";

const MAX_EVIDENCE_ITEMS = 24;

/** Usable evidence: excerpts from sources whose content or snippet was actually retrieved. */
export function buildEvidenceSet(sources: Source[]): EvidenceItem[] {
  return sources
    .filter((s) => s.retrievalStatus === "success" || s.retrievalStatus === "snippet_only")
    .flatMap((s) =>
      s.excerpts.map((e) => ({
        evidenceId: e.id,
        text: e.text,
        origin: e.origin,
        sourceTitle: s.title,
        ...(s.publisher ? { publisher: s.publisher } : {}),
        ...(s.publishedAt ? { publishedAt: s.publishedAt } : {}),
        ...(s.independenceGroup ? { independenceGroup: s.independenceGroup } : {}),
      })),
    )
    .slice(0, MAX_EVIDENCE_ITEMS);
}

export function parseAssessorOutput(raw: unknown): AssessorOutput {
  let value = raw;
  if (typeof raw === "string") {
    const unfenced = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try {
      value = JSON.parse(unfenced);
    } catch {
      throw new ProviderError("malformed", "Assessor output was not valid JSON");
    }
  }
  const parsed = AssessorOutputSchema.safeParse(value);
  if (!parsed.success) throw new ProviderError("malformed", "Assessor output failed schema validation");
  return parsed.data;
}

const OVERCLAIM = /\b(proven|definitely|certainly|undeniably|conclusively)\b|\bis (true|false)\b|\b(confirmed|verified) (true|false)\b/i;
const SUFFICIENCY_RANK: Record<Sufficiency, number> = { low: 0, moderate: 1, strong: 2 };

function allowedStatuses(supGroups: number, conGroups: number, checkable: boolean): Status[] {
  if (!checkable) return ["Unverified"];
  if (supGroups && conGroups) return ["Mixed", "Unverified"];
  if (supGroups) return ["Supported", "Unverified"];
  if (conGroups) return ["Disputed", "Unverified"];
  return ["Unverified"];
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function templateSummary(status: Status, sup: number, con: number, checkable: boolean): string {
  if (!checkable) {
    return "This claim is an opinion, prediction, or ambiguous statement, so a straightforward factual verdict may not be appropriate. The excerpts below show what the sources reviewed say.";
  }
  switch (status) {
    case "Supported":
      return `Supported by the sources reviewed: ${plural(sup, "independent line")} of evidence agree with the claim, and no contradicting evidence was found among them. This is not proof the claim is true.`;
    case "Disputed":
      return `Disputed by the sources reviewed: ${plural(con, "independent line")} of evidence contradict the claim as stated.`;
    case "Mixed":
      return `The sources reviewed conflict: ${plural(sup, "independent line")} of evidence support the claim while ${con} contradict it. See both sides below.`;
    default:
      return "Unverified: the excerpts reviewed do not clearly support or contradict the claim. This does not mean the claim is false.";
  }
}

function noEvidenceSummary(sources: Source[]): string {
  if (sources.length === 0) {
    return "Unverified: no usable source was found for this claim among the searches run. This does not mean the claim is false.";
  }
  const inaccessible = sources.filter((s) => s.retrievalStatus === "blocked" || s.retrievalStatus === "error").length;
  if (inaccessible === sources.length) {
    return "Unverified: sources were found but none could be accessed, so no evidence could be reviewed. This does not mean the claim is false.";
  }
  return "Unverified: the sources found did not contain text relevant enough to assess this claim. This does not mean the claim is false.";
}

function systemLimitations(sources: Source[], failures: SearchFailure[], queriesRun?: number): string[] {
  const out: string[] = [];
  if (failures.length > 0) {
    const of = queriesRun ? ` of ${queriesRun}` : "";
    out.push(`${plural(failures.length, "search query")}${of} failed (${[...new Set(failures.map((f) => f.code))].join(", ")}); results may be incomplete.`);
  }
  const inaccessible = sources.filter((s) => s.retrievalStatus === "blocked" || s.retrievalStatus === "error").length;
  if (inaccessible > 0) out.push(`${plural(inaccessible, "source")} could not be accessed and contributed no evidence.`);
  if (sources.some((s) => s.independence === "syndicated")) {
    out.push("Some sources repeat the same original text (for example, a syndicated press release); they were counted as one line of evidence.");
  }
  if (sources.some((s) => s.retrievalStatus === "snippet_only")) {
    out.push("Some evidence comes only from search-result snippets, not the full page.");
  }
  if (sources.some((s) => s.flags?.includes("instruction_like_text"))) {
    out.push("A source contained instruction-like text. It was treated as untrusted data and ignored.");
  }
  return out;
}

export interface AssessOptions {
  /** Number of queries originally run, for clearer failure limitations. */
  queriesRun?: number;
  /** Extra limitations to append (e.g. demo mode notice). */
  extraLimitations?: string[];
}

export interface AssessResult {
  assessment: Assessment;
  /** Sources with excerpt stance/rationale filled in from validated notes. */
  sources: Source[];
}

/**
 * Assesses one claim strictly from supplied evidence. The model proposes;
 * deterministic rules enforce: evidence IDs must exist, the status must be
 * consistent with cited evidence, and missing evidence forces Unverified.
 */
export async function assessClaim(
  claim: Claim,
  sources: Source[],
  failures: SearchFailure[],
  model: ClaimAssessorModel,
  opts: AssessOptions = {},
): Promise<AssessResult> {
  const checkable = claim.checkability === "checkable";
  const evidence = buildEvidenceSet(sources);
  const limitations = [...systemLimitations(sources, failures, opts.queriesRun), ...(opts.extraLimitations ?? [])];
  if (!checkable) {
    limitations.unshift(`Marked as ${claim.checkability} during extraction; a factual verdict may not be appropriate.`);
  }

  if (evidence.length === 0) {
    const assessment: Assessment = {
      claimId: claim.id,
      status: "Unverified",
      summary: noEvidenceSummary(sources),
      supportingEvidenceIds: [],
      contradictingEvidenceIds: [],
      contextualEvidenceIds: [],
      limitations: [...limitations, "Absence of evidence in this search is not evidence that the claim is false."],
      evidenceSufficiency: "low",
      needsMoreResearch: true,
      evidenceNotes: {},
    };
    return { assessment: AssessmentSchema.parse(assessment), sources };
  }

  const input: AssessorInput = { claim: claim.text, evidence };
  const output = await withRetry(
    () => withTimeout((signal) => model.assess(input, { signal }), LIMITS.llmTimeoutMs, "Assessment").then(parseAssessorOutput),
    { retries: LIMITS.llmMaxRetries, baseDelayMs: 100 },
  );

  // 1. Keep only notes for evidence IDs we actually supplied (T12).
  const known = new Map(evidence.map((e) => [e.evidenceId, e]));
  const notes: Assessment["evidenceNotes"] = {};
  let unknownIds = 0;
  for (const item of output.evidence) {
    if (!known.has(item.evidenceId)) {
      unknownIds++;
      continue;
    }
    if (!notes[item.evidenceId]) notes[item.evidenceId] = { stance: item.stance, rationale: item.rationale };
  }
  for (const e of evidence) {
    notes[e.evidenceId] ??= { stance: "unclear", rationale: "The assessor did not classify this excerpt." };
  }
  if (unknownIds > 0) {
    limitations.push(`The assessor referenced ${plural(unknownIds, "evidence ID")} that did not exist; those references were discarded.`);
  }

  // 2. Bucket by stance; count independent groups (syndicated copies count once).
  const idsWith = (stance: Stance) => evidence.filter((e) => notes[e.evidenceId].stance === stance).map((e) => e.evidenceId);
  const groupsFor = (ids: string[]) => new Set(ids.map((id) => known.get(id)?.independenceGroup ?? id)).size;
  const supportingEvidenceIds = idsWith("supports");
  const contradictingEvidenceIds = idsWith("contradicts");
  const contextualEvidenceIds = [...idsWith("contextual"), ...idsWith("unclear")];
  const supGroups = groupsFor(supportingEvidenceIds);
  const conGroups = groupsFor(contradictingEvidenceIds);

  // 3. Enforce a status consistent with the cited evidence.
  const allowed = allowedStatuses(supGroups, conGroups, checkable);
  let status = output.status;
  let summary = output.summary.trim();
  if (!allowed.includes(status)) {
    status = allowed[0];
    summary = templateSummary(status, supGroups, conGroups, checkable);
    if (checkable) {
      limitations.push(`The assessor proposed "${output.status}", which the cited evidence does not support; the status was set to "${status}".`);
    }
  } else if (OVERCLAIM.test(summary)) {
    summary = templateSummary(status, supGroups, conGroups, checkable);
  }

  // 4. Cap sufficiency by what the evidence can bear. It is never a probability.
  const dominant = Math.max(supGroups, conGroups);
  const onlySnippets = [...supportingEvidenceIds, ...contradictingEvidenceIds].every((id) => known.get(id)?.origin === "provider_snippet");
  let cap: Sufficiency = dominant >= 2 ? "strong" : dominant === 1 ? "moderate" : "low";
  // Several articles from one publisher (e.g. all Wikipedia) are not independent confirmation.
  const citedPublishers = new Set([...supportingEvidenceIds, ...contradictingEvidenceIds].map((id) => known.get(id)?.publisher ?? id));
  const singlePublisher = citedPublishers.size === 1 ? known.get([...supportingEvidenceIds, ...contradictingEvidenceIds][0])?.publisher : undefined;
  if (status === "Mixed" || status === "Unverified" || onlySnippets || singlePublisher) cap = SUFFICIENCY_RANK[cap] > 1 ? "moderate" : cap;
  if (singlePublisher && dominant >= 2) {
    limitations.push(`All cited evidence comes from one publisher (${singlePublisher}), so evidence sufficiency is capped at moderate.`);
  }
  if (!checkable || dominant === 0) cap = "low";
  const evidenceSufficiency = SUFFICIENCY_RANK[output.evidenceSufficiency] <= SUFFICIENCY_RANK[cap] ? output.evidenceSufficiency : cap;

  const needsMoreResearch =
    output.needsMoreResearch || status === "Unverified" || status === "Mixed" || failures.length > 0 || evidenceSufficiency === "low";

  const assessment = AssessmentSchema.parse({
    claimId: claim.id,
    status,
    summary: summary.slice(0, 1200),
    supportingEvidenceIds,
    contradictingEvidenceIds,
    contextualEvidenceIds,
    limitations: [...new Set([...limitations, ...output.limitations])].slice(0, 12),
    evidenceSufficiency,
    needsMoreResearch,
    evidenceNotes: notes,
  });

  const annotated = sources.map((s) => ({
    ...s,
    excerpts: s.excerpts.map((e) => (notes[e.id] ? { ...e, supports: notes[e.id].stance, rationale: notes[e.id].rationale } : e)),
  }));
  return { assessment, sources: annotated };
}
