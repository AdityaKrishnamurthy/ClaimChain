import { connection } from "next/server";
import { Suspense } from "react";
import { ClaimChainApp } from "@/components/claimchain-app";
import { SiteHeader } from "@/components/site-header";
import { getProviderMode } from "@/lib/config";

function Shell({ mode, children }: { mode: string; children?: React.ReactNode }) {
  return (
    <>
      <SiteHeader mode={mode} />
      <main className="paper-bg flex-1">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-16">{children}</div>
      </main>
    </>
  );
}

/** Reads provider settings per request, so changing .env.local never needs a rebuild. */
async function ConfiguredApp({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const demo = (await searchParams).demo === "1";
  const mode = getProviderMode(demo);
  return (
    <Shell mode={mode}>
      <ClaimChainApp key={demo ? "demo" : mode} mode={mode} demo={demo} />
    </Shell>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Suspense fallback={<Shell mode="" />}>
        <ConfiguredApp searchParams={searchParams} />
      </Suspense>
      <footer className="border-t border-border bg-surface">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm leading-relaxed text-muted sm:px-8">
          ClaimChain is a research aid, not an authority. Statuses describe the sources reviewed, not proven truth;
          &ldquo;Unverified&rdquo; never means false. It does not provide legal, medical, or financial advice.
        </p>
      </footer>
    </>
  );
}
