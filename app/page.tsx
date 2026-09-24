import { ClaimChainApp } from "@/components/claimchain-app";
import { SiteHeader } from "@/components/site-header";
import { getProviderMode } from "@/lib/config";

export default function Home() {
  const mode = getProviderMode();
  return (
    <>
      <SiteHeader mode={mode} />
      <main className="paper-bg flex-1">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-16">
          <ClaimChainApp mode={mode} />
        </div>
      </main>
      <footer className="border-t border-border bg-surface">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm leading-relaxed text-muted sm:px-8">
          ClaimChain is a research aid, not an authority. Statuses describe the sources reviewed, not proven truth;
          &ldquo;Unverified&rdquo; never means false. It does not provide legal, medical, or financial advice.
        </p>
      </footer>
    </>
  );
}
