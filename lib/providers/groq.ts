import { ProviderError } from "@/lib/providers/errors";
import {
  type AssessorInput,
  buildAssessorPrompt,
  buildExtractorPrompt,
  buildQueryPlannerPrompt,
  type ClaimAssessorModel,
  type ClaimExtractorModel,
} from "@/lib/providers/llm";

/**
 * Groq's OpenAI-compatible chat API. Server-only: the key is read from
 * GROQ_API_KEY at call time and never logged, returned, or sent anywhere else.
 */
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
/** Largest general-purpose model on Groq; override with GROQ_MODEL. */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

type FetchFn = typeof fetch;

/** Free-tier Groq limits tokens per minute; keep calls few and wait out short limits. */
const MAX_CONCURRENT = 2;
const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_RETRY_WAIT_MS = 10_000;

/**
 * Hard ceiling on Groq calls per hour across all users of this server, so a
 * public deployment can't drain the key's quota. CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR
 * overrides the default.
 */
const DEFAULT_MAX_CALLS_PER_HOUR = 300;
const HOUR_MS = 60 * 60 * 1_000;
const budget = { windowStart: 0, used: 0 };

function maxCallsPerHour(): number {
  const n = Number(process.env.CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_CALLS_PER_HOUR;
}

function spendBudget(now = Date.now()) {
  if (now - budget.windowStart >= HOUR_MS) {
    budget.windowStart = now;
    budget.used = 0;
  }
  if (budget.used >= maxCallsPerHour()) {
    throw new ProviderError("budget_exhausted", "Hourly AI call budget reached", budget.windowStart + HOUR_MS - now);
  }
  budget.used++;
}

/** Test hook. */
export function resetGroqBudget() {
  budget.windowStart = 0;
  budget.used = 0;
}

let active = 0;
const waiters: (() => void)[] = [];

async function acquire() {
  while (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiters.push(resolve));
  active++;
}

function release() {
  active--;
  waiters.shift()?.();
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new ProviderError("timeout", "Groq request aborted"));
    }, { once: true });
  });
}

function retryAfterMs(res: Response): number | undefined {
  const seconds = Number(res.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1_000) : undefined;
}

export function groqModel(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
}

interface ChatOptions {
  system: string;
  user: string;
  signal: AbortSignal;
  maxTokens: number;
  fetchFn?: FetchFn;
}

/** Returns the assistant message text (expected to be a JSON object string). */
export async function groqChat(opts: ChatOptions): Promise<string> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) throw new ProviderError("config", "GROQ_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    try {
      spendBudget();
      await acquire();
      try {
        return await groqChatOnce(opts, key);
      } finally {
        release();
      }
    } catch (err) {
      const wait = err instanceof ProviderError && err.kind === "rate_limited" ? (err.retryAfterMs ?? 2_000 * 2 ** attempt) : undefined;
      if (wait === undefined || attempt >= MAX_RATE_LIMIT_RETRIES || wait > MAX_RETRY_WAIT_MS) throw err;
      await sleep(wait, opts.signal);
    }
  }
}

async function groqChatOnce({ system, user, signal, maxTokens, fetchFn = fetch }: ChatOptions, key: string): Promise<string> {
  let res: Response;
  try {
    res = await fetchFn(ENDPOINT, {
      method: "POST",
      signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: groqModel(),
        temperature: 0,
        max_completion_tokens: maxTokens,
        reasoning_effort: "medium",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
  } catch (err) {
    if (signal.aborted) throw new ProviderError("timeout", "Groq request aborted");
    throw new ProviderError("provider_error", `Groq request failed: ${(err as Error).name}`);
  }

  if (res.status === 401 || res.status === 403) throw new ProviderError("config", "Groq rejected the API key");
  if (res.status === 429) throw new ProviderError("rate_limited", "Groq rate limit", retryAfterMs(res));
  // 400 with json_validate_failed means the model produced invalid JSON.
  if (res.status === 400) throw new ProviderError("malformed", "Groq could not produce valid JSON");
  if (!res.ok) throw new ProviderError("provider_error", `Groq returned HTTP ${res.status}`);

  let data: { choices?: { message?: { content?: unknown } }[] };
  try {
    data = await res.json();
  } catch {
    throw new ProviderError("malformed", "Groq returned invalid JSON");
  }
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new ProviderError("malformed", "Groq returned no content");
  return content;
}

export class GroqClaimExtractor implements ClaimExtractorModel {
  readonly name = `groq:${groqModel()}`;

  constructor(private readonly fetchFn: FetchFn = fetch) {}

  async extract(text: string, opts: { signal: AbortSignal }): Promise<unknown> {
    const { system, user } = buildExtractorPrompt(text);
    return groqChat({ system, user, signal: opts.signal, maxTokens: 4_000, fetchFn: this.fetchFn });
  }
}

export class GroqClaimAssessor implements ClaimAssessorModel {
  readonly name = `groq:${groqModel()}`;

  constructor(private readonly fetchFn: FetchFn = fetch) {}

  async assess(input: AssessorInput, opts: { signal: AbortSignal }): Promise<unknown> {
    const { system, user } = buildAssessorPrompt(input);
    return groqChat({ system, user, signal: opts.signal, maxTokens: 4_000, fetchFn: this.fetchFn });
  }
}

/** Asks the model for search queries; returns [] for anything it cannot use. */
export async function planQueriesWithGroq(claim: string, fetchFn: FetchFn = fetch): Promise<string[]> {
  const { system, user } = buildQueryPlannerPrompt(claim);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const raw = await groqChat({ system, user, signal: controller.signal, maxTokens: 800, fetchFn });
    const parsed = JSON.parse(raw) as { queries?: unknown };
    return Array.isArray(parsed.queries) ? parsed.queries.filter((q): q is string => typeof q === "string") : [];
  } finally {
    clearTimeout(timer);
  }
}
