import { ProviderError } from "@/lib/providers/errors";
import {
  type AssessorInput,
  buildAssessorPrompt,
  buildExtractorPrompt,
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
export async function groqChat({ system, user, signal, maxTokens, fetchFn = fetch }: ChatOptions): Promise<string> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) throw new ProviderError("config", "GROQ_API_KEY is not set");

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
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after"));
    throw new ProviderError("rate_limited", "Groq rate limit", Number.isFinite(retryAfter) ? retryAfter * 1_000 : undefined);
  }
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
