# Decisions and Trade-offs

1. **Evidence-first, not truth-oracle:** The product reports what reviewed sources support or dispute; it does not promise certainty.
2. **Four statuses:** Supported, Disputed, Mixed, Unverified. This prevents a binary true/false framing when evidence is incomplete or conflicting.
3. **Pasted text first:** Simplifies the MVP and keeps the main workflow testable within a short build window.
4. **Mock provider before live provider:** Enables deterministic tests and a working demo even without API credentials.
5. **One real search provider initially:** Avoids integration sprawl. Keep the adapter replaceable.
6. **No automatic actions outside the app:** Research only; no posting or messaging.
7. **No persistence by default:** Minimize sensitive input retention; add storage only if a demonstrated need exists.
8. **Human-editable claims:** Claim extraction can be imperfect, so users must be able to correct the list before research.
9. **Source independence is not assumed:** Deduplicate obvious copies and note when independence cannot be established.
10. **No fabricated confidence:** Evidence sufficiency is qualitative and separate from probability of truth.
