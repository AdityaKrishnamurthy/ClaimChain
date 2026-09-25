import { referencesUrl } from "@/lib/research/references";
import type { Source, Stance } from "@/lib/schemas/source";

type Excerpt = Source["excerpts"][number];

export const STANCE_STYLE: Record<Stance, { bar: string; label: string; text: string }> = {
  supports: { bar: "border-supported", label: "Supports", text: "text-supported" },
  contradicts: { bar: "border-disputed", label: "Contradicts", text: "text-disputed" },
  contextual: { bar: "border-unverified", label: "Context", text: "text-unverified" },
  unclear: { bar: "border-border-strong", label: "Unclear", text: "text-subtle" },
};

function Chip({ children, tone = "neutral", title }: { children: React.ReactNode; tone?: "neutral" | "demo" | "warn"; title?: string }) {
  const tones = {
    neutral: "bg-surface-muted text-muted",
    demo: "bg-demo-soft text-demo",
    warn: "bg-mixed-soft text-mixed",
  };
  return (
    <span title={title} className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function SourceMeta({ source, compact = false }: { source: Source; compact?: boolean }) {
  let host = "";
  try {
    host = new URL(source.url).hostname.replace(/^www\./, "");
  } catch {
    host = source.url;
  }
  const refs = referencesUrl(source);
  return (
    <div className="min-w-0">
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={`group inline-flex max-w-full items-baseline gap-1 font-medium text-foreground hover:text-accent ${compact ? "text-[0.95rem]" : "text-base"}`}
      >
        <span className="truncate underline decoration-border-strong underline-offset-2 group-hover:decoration-accent">{source.title}</span>
        <span aria-hidden="true" className="shrink-0 text-xs text-subtle group-hover:text-accent">
          ↗
        </span>
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        {source.publisher && <span>{source.publisher}</span>}
        <span className="text-subtle">{host}</span>
        <span>
          {source.publishedAt ? (
            <time dateTime={source.publishedAt}>{source.publishedAt}</time>
          ) : source.updatedAt ? (
            <span title="Date of the latest revision, not a publication date">
              Last edited <time dateTime={source.updatedAt}>{source.updatedAt}</time>
            </span>
          ) : (
            <em className="text-subtle">Date unavailable</em>
          )}
        </span>
        {refs && (
          <a
            href={refs}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="font-medium text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
            title="Wikipedia's statements should be checked against the sources it cites"
          >
            Check its cited sources ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {source.retrievalStatus === "success" && <Chip title="Excerpt cut from the retrieved page text">Full page</Chip>}
        {source.retrievalStatus === "snippet_only" && (
          <Chip tone="warn" title="Only the search provider's snippet was available">
            Snippet only
          </Chip>
        )}
        {source.isDemoFixture && (
          <Chip tone="demo" title="Synthetic fixture about a fictional town; not a real source">
            Synthetic demo source
          </Chip>
        )}
        {source.independence === "syndicated" && (
          <Chip tone="warn" title="Near-identical text to another source; counted once as evidence">
            Shared text · counted once
          </Chip>
        )}
        {source.duplicateUrls && source.duplicateUrls.length > 0 && (
          <Chip title={source.duplicateUrls.join("\n")}>+{source.duplicateUrls.length} duplicate URL merged</Chip>
        )}
        {source.flags?.includes("instruction_like_text") && (
          <Chip tone="warn" title="This page contains text addressed to AI systems. It was treated as data and ignored.">
            Instruction-like text ignored
          </Chip>
        )}
      </div>
    </div>
  );
}

export function EvidenceCard({ excerpt, source }: { excerpt: Excerpt; source: Source }) {
  const style = STANCE_STYLE[excerpt.supports];
  return (
    <article className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <figure>
        <blockquote className={`border-l-[3px] pl-3.5 ${style.bar}`}>
          <p className="font-display text-[1.08rem] leading-relaxed text-foreground">
            <span aria-hidden="true" className="mr-0.5 text-subtle">
              “
            </span>
            {excerpt.text}
            <span aria-hidden="true" className="ml-0.5 text-subtle">
              ”
            </span>
          </p>
          <p className="mt-1.5 text-xs uppercase tracking-wide text-subtle">
            Verbatim {excerpt.origin === "provider_snippet" ? "from search snippet" : "from source"}
          </p>
        </blockquote>
        {excerpt.rationale && (
          <p className="mt-3 rounded-lg bg-surface-muted px-3 py-2 text-sm text-muted">
            <span className={`font-semibold ${style.text}`}>{style.label}</span>
            <span className="text-subtle"> · ClaimChain&apos;s reading: </span>
            {excerpt.rationale}
          </p>
        )}
        <figcaption className="mt-3 border-t border-border pt-3">
          <SourceMeta source={source} />
        </figcaption>
      </figure>
    </article>
  );
}
