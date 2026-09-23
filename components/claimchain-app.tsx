"use client";

import { useState } from "react";
import { ClaimReview, type ReviewClaim, toReviewClaims } from "@/components/claim-review";
import { InputStage, validateInputLocally } from "@/components/input-stage";
import { StageStepper } from "@/components/stage-stepper";
import { ClientApiError, extractClaimsRequest } from "@/lib/client/api";

type Stage = "input" | "review";

export function ClaimChainApp({ mode }: { mode: string }) {
  const [stage, setStage] = useState<Stage>("input");
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string>();
  const [extracting, setExtracting] = useState(false);
  const [claims, setClaims] = useState<ReviewClaim[]>([]);

  async function handleExtract() {
    const localError = validateInputLocally(text);
    setInputError(localError);
    if (localError) return;
    setExtracting(true);
    try {
      const res = await extractClaimsRequest(text);
      setClaims(toReviewClaims(res.claims));
      setStage("review");
    } catch (err) {
      setInputError(err instanceof ClientApiError ? err.message : "Claim extraction failed unexpectedly.");
    } finally {
      setExtracting(false);
    }
  }

  return (
    <>
      <StageStepper current={stage === "input" ? 0 : 1} />
      {stage === "input" ? (
        <InputStage
          text={text}
          onTextChange={setText}
          onSubmit={handleExtract}
          busy={extracting}
          error={inputError}
          isDemo={mode === "mock"}
        />
      ) : (
        <ClaimReview
          claims={claims}
          onChange={setClaims}
          onBack={() => setStage("input")}
          onResearch={() => undefined}
          researchDisabledReason="Research is added in the next milestone."
        />
      )}
    </>
  );
}
