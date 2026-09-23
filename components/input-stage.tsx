"use client";

import { useId } from "react";
import { LIMITS } from "@/lib/config";
import { DEMO_ARTICLE } from "@/lib/demo/fixtures";

interface InputStageProps {
  text: string;
  onTextChange: (text: string) => void;
  onSubmit: () => void;
  busy: boolean;
  error?: string;
  isDemo: boolean;
}

export function validateInputLocally(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed.length === 0) return "Paste some text to analyze first.";
  if (trimmed.length < LIMITS.minInputChars) return `Please paste at least ${LIMITS.minInputChars} characters of text.`;
  if (trimmed.length > LIMITS.maxInputChars)
    return `Text is limited to ${LIMITS.maxInputChars.toLocaleString("en-US")} characters.`;
  return undefined;
}

export function InputStage({ text, onTextChange, onSubmit, busy, error, isDemo }: InputStageProps) {
  const fieldId = useId();
  const hintId = useId();
  const errorId = useId();
  const length = text.trim().length;
  const over = length > LIMITS.maxInputChars;

  return (
    <section aria-labelledby={`${fieldId}-label`} className="animate-rise">
      <div className="mb-8 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Check the claims, <span className="text-accent">see the evidence.</span>
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          Paste an article or post. ClaimChain pulls out individual factual claims, gathers sources, and shows what
          the sources reviewed support, dispute, or leave unverified — with every excerpt on display.
        </p>
      </div>

      <form
        className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <label id={`${fieldId}-label`} htmlFor={fieldId} className="text-sm font-semibold">
            Text to analyze
          </label>
          {isDemo && (
            <button
              type="button"
              onClick={() => onTextChange(DEMO_ARTICLE)}
              className="rounded-lg px-2.5 py-1 text-sm font-medium text-demo hover:bg-demo-soft"
            >
              Load synthetic demo article
            </button>
          )}
        </div>
        <textarea
          id={fieldId}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          rows={9}
          placeholder="Paste an article, essay, or social post…"
          aria-describedby={`${hintId}${error ? ` ${errorId}` : ""}`}
          aria-invalid={Boolean(error) || over}
          className="w-full resize-y rounded-xl border border-border-strong bg-background/60 p-4 text-base leading-relaxed placeholder:text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-ring/30"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p id={hintId} className={`text-xs ${over ? "font-semibold text-disputed" : "text-subtle"}`}>
            {length.toLocaleString("en-US")} / {LIMITS.maxInputChars.toLocaleString("en-US")} characters · pasted
            text is not stored
          </p>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:text-background"
          >
            {busy && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                aria-hidden="true"
              />
            )}
            {busy ? "Extracting claims…" : "Extract claims"}
          </button>
        </div>
        {error && (
          <p id={errorId} role="alert" className="mt-3 rounded-lg bg-disputed-soft px-3 py-2 text-sm text-disputed">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
