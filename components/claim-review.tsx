"use client";

import { useState } from "react";
import { LIMITS } from "@/lib/config";
import type { Checkability, Claim } from "@/lib/schemas/claim";

export interface ReviewClaim extends Claim {
  selected: boolean;
}

const CHECKABILITY_LABEL: Record<Checkability, { label: string; className: string }> = {
  checkable: { label: "Checkable", className: "bg-accent-soft text-accent" },
  opinion: { label: "Opinion", className: "bg-mixed-soft text-mixed" },
  prediction: { label: "Prediction", className: "bg-demo-soft text-demo" },
  ambiguous: { label: "Ambiguous", className: "bg-unverified-soft text-unverified" },
};

export function CheckabilityBadge({ value }: { value: Checkability }) {
  const { label, className } = CHECKABILITY_LABEL[value];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>{label}</span>;
}

export function toClaim({ id, text, checkability, extractionNote }: ReviewClaim): Claim {
  return { id, text: text.trim(), checkability, ...(extractionNote ? { extractionNote } : {}) };
}

export function toReviewClaims(claims: Claim[]): ReviewClaim[] {
  return claims.map((c) => ({ ...c, selected: c.checkability === "checkable" }));
}

interface ClaimReviewProps {
  claims: ReviewClaim[];
  onChange: (claims: ReviewClaim[]) => void;
  onBack: () => void;
  onResearch: () => void;
  researchDisabledReason?: string;
}

export function ClaimReview({ claims, onChange, onBack, onResearch, researchDisabledReason }: ClaimReviewProps) {
  const [nextId, setNextId] = useState(1);
  const selectedCount = claims.filter((c) => c.selected).length;

  const update = (id: string, patch: Partial<ReviewClaim>) =>
    onChange(claims.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const addClaim = () => {
    if (claims.length >= LIMITS.maxClaims) return;
    onChange([...claims, { id: `u${nextId}`, text: "", checkability: "checkable", selected: true }]);
    setNextId(nextId + 1);
  };

  return (
    <section aria-labelledby="review-heading" className="animate-rise">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id="review-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Review the extracted claims
          </h2>
          <p className="mt-3 text-lg leading-relaxed text-muted">
            Extraction can be imperfect. Edit wording, remove claims you don&apos;t need, and choose which ones to
            research. Opinions and predictions are unselected by default because a factual verdict may not fit them.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground"
        >
          ← Edit text
        </button>
      </div>

      {claims.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center">
          <p className="font-medium">No claims were extracted from this text.</p>
          <p className="mt-1 text-sm text-muted">
            It may contain only questions or very short fragments. You can add a claim manually.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {claims.map((claim, index) => (
            <ClaimRow
              key={claim.id}
              claim={claim}
              index={index}
              onToggle={() => update(claim.id, { selected: !claim.selected })}
              onSave={(text) => update(claim.id, { text })}
              onRemove={() => onChange(claims.filter((c) => c.id !== claim.id))}
            />
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={addClaim}
          disabled={claims.length >= LIMITS.maxClaims}
          className="rounded-xl border border-border-strong bg-surface px-5 py-3 text-base font-medium shadow-card hover:bg-surface-muted disabled:opacity-50"
        >
          + Add a claim
        </button>
        <div className="flex flex-col items-stretch gap-1 sm:items-end">
          <button
            type="button"
            onClick={onResearch}
            disabled={selectedCount === 0 || Boolean(researchDisabledReason)}
            className="rounded-xl bg-accent px-6 py-3 text-base font-semibold text-white shadow-card transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:text-background"
          >
            Research {selectedCount} selected {selectedCount === 1 ? "claim" : "claims"}
          </button>
          {(researchDisabledReason || selectedCount === 0) && (
            <p className="text-xs text-subtle">{researchDisabledReason ?? "Select at least one claim to research."}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function ClaimRow({
  claim,
  index,
  onToggle,
  onSave,
  onRemove,
}: {
  claim: ReviewClaim;
  index: number;
  onToggle: () => void;
  onSave: (text: string) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(claim.text === "");
  const [draft, setDraft] = useState(claim.text);
  const trimmed = draft.trim();
  const invalid = trimmed.length === 0 || trimmed.length > LIMITS.maxClaimChars;
  const checkboxId = `select-${claim.id}`;

  return (
    <li
      className={`rounded-2xl border bg-surface p-5 shadow-card transition sm:p-6 ${
        claim.selected ? "border-accent/40 ring-2 ring-accent/10" : "border-border"
      }`}
    >
      <div className="flex items-start gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={claim.selected}
          onChange={onToggle}
          disabled={editing}
          className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded accent-[var(--accent)]"
          aria-label={`Research claim ${index + 1}`}
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-subtle">Claim {index + 1}</span>
            <CheckabilityBadge value={claim.checkability} />
          </div>
          {editing ? (
            <div>
              <label htmlFor={`edit-${claim.id}`} className="sr-only">
                Claim {index + 1} text
              </label>
              <textarea
                id={`edit-${claim.id}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={2}
                autoFocus
                className="w-full rounded-lg border border-border-strong bg-background/60 p-3 text-[1.05rem] focus:border-accent focus:outline-none focus:ring-2 focus:ring-ring/30"
              />
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={invalid}
                  onClick={() => {
                    onSave(trimmed);
                    setEditing(false);
                  }}
                  className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50 dark:text-background"
                >
                  Save
                </button>
                {claim.text !== "" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(claim.text);
                      setEditing(false);
                    }}
                    className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface-muted"
                  >
                    Cancel
                  </button>
                )}
                <span className={`ml-auto text-xs ${trimmed.length > LIMITS.maxClaimChars ? "text-disputed" : "text-subtle"}`}>
                  {trimmed.length}/{LIMITS.maxClaimChars}
                </span>
              </div>
            </div>
          ) : (
            <label htmlFor={checkboxId} className="block cursor-pointer text-[1.05rem] leading-relaxed">
              {claim.text}
            </label>
          )}
          {claim.extractionNote && !editing && <p className="mt-1.5 text-sm text-muted">{claim.extractionNote}</p>}
        </div>
        {!editing && (
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => {
                setDraft(claim.text);
                setEditing(true);
              }}
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft"
              aria-label={`Edit claim ${index + 1}`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted hover:bg-disputed-soft hover:text-disputed"
              aria-label={`Remove claim ${index + 1}`}
            >
              Remove
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
