import type { Status, Sufficiency } from "@/lib/schemas/assessment";

export const STATUS_STYLE: Record<Status, { className: string; icon: string; blurb: string }> = {
  Supported: {
    className: "bg-supported-soft text-supported border-supported/30",
    icon: "✓",
    blurb: "Supported by the sources reviewed — not proof of truth.",
  },
  Disputed: {
    className: "bg-disputed-soft text-disputed border-disputed/30",
    icon: "✕",
    blurb: "Relevant sources reviewed contradict the claim.",
  },
  Mixed: {
    className: "bg-mixed-soft text-mixed border-mixed/30",
    icon: "◐",
    blurb: "Credible sources reviewed conflict or support different parts.",
  },
  Unverified: {
    className: "bg-unverified-soft text-unverified border-unverified/30",
    icon: "?",
    blurb: "Not enough usable evidence. This does not mean false.",
  },
};

export function StatusBadge({ status, size = "md" }: { status: Status; size?: "sm" | "md" | "lg" }) {
  const s = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${s.className} ${
        size === "sm" ? "px-2 py-0.5 text-xs" : size === "lg" ? "px-4 py-1.5 text-base shadow-card" : "px-3 py-1 text-sm"
      }`}
      title={s.blurb}
    >
      <span aria-hidden="true" className="font-bold">
        {s.icon}
      </span>
      {status}
    </span>
  );
}

const SUFFICIENCY_BARS: Record<Sufficiency, number> = { low: 1, moderate: 2, strong: 3 };

/** Qualitative evidence sufficiency. Deliberately not a percentage or probability. */
export function SufficiencyMeter({ value }: { value: Sufficiency }) {
  const filled = SUFFICIENCY_BARS[value];
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted" title="How much usable evidence was reviewed. This is not a probability that the claim is true.">
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`w-2 rounded-sm ${i <= filled ? "bg-foreground/70" : "bg-border-strong"}`} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      <span>
        Evidence sufficiency: <strong className="font-semibold text-foreground">{value}</strong>
      </span>
    </span>
  );
}
