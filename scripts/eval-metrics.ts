import type { EvalResult } from "./eval";

const GOLD_CLASSES = ["Supported", "Disputed", "Unverified"] as const;
const PREDICTIONS = [...GOLD_CLASSES, "Mixed", "Error"] as const;
type Gold = typeof GOLD_CLASSES[number];

function ratio(numerator: number, denominator: number) {
  return { numerator, denominator, value: denominator > 0 ? numerator / denominator : null };
}

function citedSources(result: EvalResult): number {
  const { assessment, search } = result;
  if (!assessment || !search) return 0;
  const cited = new Set([
    ...assessment.supportingEvidenceIds,
    ...assessment.contradictingEvidenceIds,
    ...assessment.contextualEvidenceIds,
  ]);
  return search.sources.filter((source) => source.excerpts.some(({ id }) => cited.has(id))).length;
}

function reviewHint(result: EvalResult): string {
  if (result.error) return `Review infrastructure failure (${result.error.code}).`;
  const sources = result.search?.sources ?? [];
  if (sources.length === 0) return "Review search misses.";
  if (sources.every((source) => source.excerpts.length === 0)) return "Review excerpt selection.";
  return "Compare retrieved excerpts with the FEVER evidence and inspect the model assessment.";
}

export function summarizeEvaluation(results: EvalResult[]) {
  const matrix = {
    Supported: { Supported: 0, Disputed: 0, Unverified: 0, Mixed: 0, Error: 0 },
    Disputed: { Supported: 0, Disputed: 0, Unverified: 0, Mixed: 0, Error: 0 },
    Unverified: { Supported: 0, Disputed: 0, Unverified: 0, Mixed: 0, Error: 0 },
  };
  for (const { row, assessment } of results) matrix[row.gold][assessment?.status ?? "Error"]++;
  const correct = GOLD_CLASSES.reduce((count, label) => count + matrix[label][label], 0);
  const precision = (label: Gold) => ratio(
    matrix[label][label],
    GOLD_CLASSES.reduce((count, gold) => count + matrix[gold][label], 0),
  );
  const recall = (label: Gold) => ratio(
    matrix[label][label],
    PREDICTIONS.reduce((count, prediction) => count + matrix[label][prediction], 0),
  );
  const timings = results.map(({ elapsedMs }) => elapsedMs).sort((a, b) => a - b);
  const middle = Math.floor(timings.length / 2);
  const median = timings.length === 0 ? null :
    timings.length % 2 === 1 ? timings[middle] : (timings[middle - 1] + timings[middle]) / 2;

  return {
    claims: results.length,
    agreement: ratio(correct, results.length),
    perClass: Object.fromEntries(GOLD_CLASSES.map((label) => [label, { precision: precision(label), recall: recall(label) }])),
    confusionMatrix: matrix,
    mixed: GOLD_CLASSES.reduce((count, label) => count + matrix[label].Mixed, 0),
    errors: GOLD_CLASSES.reduce((count, label) => count + matrix[label].Error, 0),
    falseSupportedRate: ratio(matrix.Disputed.Supported + matrix.Unverified.Supported,
      results.filter(({ row }) => row.gold !== "Supported").length),
    averageSourcesCited: ratio(results.reduce((count, result) => count + citedSources(result), 0),
      results.filter(({ assessment }) => assessment !== undefined).length),
    medianTimeMs: median,
    llmCallsPerClaim: ratio(results.reduce((count, result) => count + result.llmCalls, 0), results.length),
    failureExamples: results.filter(({ row, assessment }) => row.gold !== assessment?.status).slice(0, 10)
      .map(({ row, assessment, ...result }) => ({
        id: row.id,
        claim: row.claim,
        gold: row.gold,
        predicted: assessment?.status ?? "Error",
        goldEvidencePages: row.evidencePages,
        retrievedPages: result.search?.sources.map(({ title, url }) => ({ title, url })) ?? [],
        reviewHint: reviewHint({ row, assessment, ...result }),
      })),
  };
}
