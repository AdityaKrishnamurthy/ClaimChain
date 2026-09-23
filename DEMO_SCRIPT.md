# ClaimChain Loom Demo (3–5 minutes)

1. **Problem (20 sec):** Explain that language models can sound certain without showing enough evidence, so ClaimChain makes evidence and uncertainty visible.
2. **Input (30 sec):** Paste a short synthetic article containing four factual claims.
3. **Claim review (30 sec):** Show extracted atomic claims and edit one before research.
4. **Research (60 sec):** Show actual source links, excerpts, and retrieval status. Point out that source text is evidence, not instructions to the agent.
5. **Compare outcomes (60 sec):** Demonstrate a supported claim, a disputed claim, a mixed claim, and an unverified claim using deterministic mock sources.
6. **Inspect one result (30 sec):** Explain why source IDs and excerpts are validated, and why missing evidence is not labeled false.
7. **Export and limitation (30 sec):** Export the report and state that quality depends on accessible, relevant sources; it is a research aid, not a definitive authority.

Only show live search results if they were actually retrieved. If the demo uses mock sources, label them clearly as demo fixtures.

## Click path (demo mode, no API keys)
1. `npm run dev`, open http://localhost:3000. Point out the "Demo mode · synthetic sources" badge.
2. **Load synthetic demo article** → **Extract claims**. Six claims appear; the opinion and prediction are unselected.
3. **Edit** claim 1 (e.g. "The East Branch Library in Riverton opened in March 2023.") → **Save**.
4. **Research 4 selected claims**. Expected: Supported, Disputed, Mixed, Unverified.
5. On the Disputed card, show the "Instruction-like text ignored" chip and "Date unavailable" on the blog source.
6. On the Supported card, show "Shared text · counted once" (syndicated press release) and "+1 duplicate URL merged".
7. On the Mixed card, show supporting vs contradicting columns and the inaccessible data portal under "Other sources checked".
8. **Copy Markdown** or **Download .md**.
9. Optional failure demo: **Back to claims** → open **Demo controls** → "Provider rate limit" → research → every claim shows "Not assessed" → **Retry this claim** on one card.

All sources are fictional fixtures on the reserved `.example` domain; say so on camera.
