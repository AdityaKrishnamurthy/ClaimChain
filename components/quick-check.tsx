"use client";

import { useId, useState } from "react";
import { LIMITS } from "@/lib/config";

const MIN_CLAIM_CHARS = 10;

export function validateSingleClaim(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed.length < MIN_CLAIM_CHARS) return "Type a complete claim, for example “The Taj Mahal was built by Akbar.”";
  if (trimmed.length > LIMITS.maxClaimChars) return `A single claim is limited to ${LIMITS.maxClaimChars} characters. Paste longer text above instead.`;
  return undefined;
}

/** One-sentence shortcut: research a single claim without extraction or review. */
export function QuickCheck({ onCheck, disabled }: { onCheck: (claim: string) => void; disabled?: boolean }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const inputId = useId();
  const errorId = useId();

  return (
    <section aria-labelledby={`${inputId}-label`} className="animate-rise mt-6 rounded-3xl border border-border bg-surface/80 p-5 shadow-card backdrop-blur sm:p-6">
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const problem = validateSingleClaim(value);
          setError(problem);
          if (!problem) onCheck(value);
        }}
      >
        <div className="min-w-0 flex-1">
          <label id={`${inputId}-label`} htmlFor={inputId} className="mb-1.5 block text-base font-semibold">
            Or check one claim
          </label>
          <input
            id={inputId}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. The Great Wall of China is visible from the Moon."
            maxLength={LIMITS.maxClaimChars + 50}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="w-full rounded-xl border border-border-strong bg-background/60 px-4 py-3 text-[1.05rem] placeholder:text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
        </div>
        <button
          type="submit"
          disabled={disabled}
          className="shrink-0 rounded-xl border border-accent/40 bg-accent-soft px-5 py-3 text-base font-semibold text-accent transition hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-60 dark:hover:text-background"
        >
          Check this claim
        </button>
      </form>
      {error && (
        <p id={errorId} role="alert" className="mt-3 rounded-lg bg-disputed-soft px-3 py-2 text-sm text-disputed">
          {error}
        </p>
      )}
    </section>
  );
}
