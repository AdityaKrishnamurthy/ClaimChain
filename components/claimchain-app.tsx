"use client";

import { useState } from "react";
import { InputStage, validateInputLocally } from "@/components/input-stage";

export function ClaimChainApp({ mode }: { mode: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();

  return (
    <InputStage
      text={text}
      onTextChange={setText}
      onSubmit={() => setError(validateInputLocally(text))}
      busy={false}
      error={error}
      isDemo={mode === "mock"}
    />
  );
}
