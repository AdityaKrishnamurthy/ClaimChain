import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { GroqClaimAssessor, groqModel, planQueriesWithGroq } from "@/lib/providers/groq";
import { errorCodeFor, ProviderError, publicMessageFor } from "@/lib/providers/errors";
import { providerLimitations } from "@/lib/providers/registry";
import { createWikipediaPageFetcher, WikipediaSearchProvider } from "@/lib/providers/wikipedia";
import { assessClaim } from "@/lib/research/assess-claim";
import { researchClaim, toSearchResponse } from "@/lib/research/run-search";
import { ClaimSchema } from "@/lib/schemas/claim";
import type { Assessment } from "@/lib/schemas/assessment";
import { summarizeEvaluation } from "./eval-metrics";
import type { SearchResponse } from "@/lib/schemas/api";

const GOLD = { SUPPORTS: "Supported", REFUTES: "Disputed", "NOT ENOUGH INFO": "Unverified" } as const;
const FeverRow = z.object({
  id: z.number().int().positive(),
  claim: ClaimSchema.shape.text,
  label: z.enum(["SUPPORTS", "REFUTES", "NOT ENOUGH INFO"]),
  gold: z.enum(["Supported", "Disputed", "Unverified"]),
  evidencePages: z.array(z.string()),
}).refine(({ label, gold }) => GOLD[label] === gold, "Gold status does not match the FEVER label.");

type FeverRow = z.infer<typeof FeverRow>;

export interface EvalResult {
  row: FeverRow;
  search?: SearchResponse;
  assessment?: Assessment;
  error?: { code: string; message: string };
  elapsedMs: number;
  llmCalls: number;
}

async function main() {
  const { values } = parseArgs({
    options: { limit: { type: "string", default: "100" }, validate: { type: "boolean" } },
  });
  const input = await readFile(resolve("eval/claims.jsonl"), "utf8");
  const rows = input.trim().split(/\r?\n/).map((line) => FeverRow.parse(JSON.parse(line)));
  if (new Set(rows.map(({ id }) => id)).size !== rows.length) throw new Error("Duplicate FEVER claim IDs.");
  const limit = Number(values.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > rows.length) {
    throw new Error(`--limit must be an integer between 1 and ${rows.length}.`);
  }
  const selected = rows.slice(0, limit);
  if (values.validate) {
    console.log(JSON.stringify({
      claims: selected.length,
      counts: Object.fromEntries(Object.values(GOLD).map((gold) => [gold, selected.filter((row) => row.gold === gold).length])),
    }));
    return;
  }

  const missing = ["GROQ_API_KEY", "WIKIMEDIA_CONTACT"].filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) throw new Error(`Set these variables in the process environment before running live evaluation: ${missing.join(", ")}.`);

  process.env.CLAIMCHAIN_SEARCH_PROVIDER = "wikipedia";
  process.env.CLAIMCHAIN_LLM_PROVIDER = "groq";
  const limitations = providerLimitations();
  const provider = new WikipediaSearchProvider();
  const fetchPage = createWikipediaPageFetcher();
  const directory = resolve("eval/results");
  await mkdir(directory, { recursive: true });
  const startedAt = new Date().toISOString();
  const file = resolve(directory, `${startedAt.replaceAll(":", "-")}.jsonl`);
  await writeFile(file, "", { flag: "wx" });
  console.log(`Running ${selected.length} FEVER claims with ${groqModel()}. Results: ${file}`);

  const results: EvalResult[] = [];
  for (const row of selected) {
    const started = performance.now();
    let llmCalls = 0;
    const countedFetch: typeof fetch = (input, init) => {
      llmCalls++;
      return fetch(input, init);
    };
    const claim = ClaimSchema.parse({ id: `fever-${row.id}`, text: row.claim, checkability: "checkable" });
    let search: SearchResponse | undefined;
    let assessment: Assessment | undefined;
    let error: EvalResult["error"];
    try {
      search = toSearchResponse(await researchClaim(claim, provider, {
        fetchPage,
        planQueries: (text) => planQueriesWithGroq(text, countedFetch),
      }));
      if (search.researchStatus === "failed") {
        const first = search.failures[0];
        error = { code: first?.code ?? "PROVIDER_ERROR", message: first?.message ?? "All searches failed." };
      } else {
        ({ assessment } = await assessClaim(claim, search.sources, search.failures, new GroqClaimAssessor(countedFetch), {
          queriesRun: search.queries.length,
          extraLimitations: limitations,
        }));
      }
    } catch (err) {
      const code = errorCodeFor(err, "ASSESSMENT_MALFORMED");
      error = { code, message: publicMessageFor(code) };
    }
    const result: EvalResult = { row, search, assessment, error, elapsedMs: performance.now() - started, llmCalls };
    results.push(result);
    await appendFile(file, `${JSON.stringify(result)}\n`);
    console.log(`${row.id}: ${assessment?.status ?? error?.code ?? "INTERNAL"}`);
    if (error?.code === "BUDGET_EXHAUSTED") break;
  }

  const metrics = {
    model: groqModel(),
    startedAt,
    requestedClaims: limit,
    ...summarizeEvaluation(results),
  };
  const metricsFile = file.replace(/\.jsonl$/, ".metrics.json");
  await writeFile(metricsFile, `${JSON.stringify(metrics, null, 2)}\n`, { flag: "wx" });
  console.log(`Metrics: ${metricsFile}`);
  if (results.at(-1)?.error?.code === "BUDGET_EXHAUSTED") {
    throw new ProviderError("budget_exhausted", "The evaluation exhausted its Groq call budget. Partial results and metrics were saved.");
  }
}

void main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Evaluation failed.");
  process.exitCode = 1;
});
