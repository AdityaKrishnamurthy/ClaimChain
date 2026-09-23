// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ClaimReview, type ReviewClaim, toReviewClaims } from "@/components/claim-review";

const initial = toReviewClaims([
  { id: "c1", text: "The bridge opened in 2020.", checkability: "checkable" },
  { id: "c2", text: "The town is the most charming in the valley.", checkability: "opinion" },
]);

function Harness({ onResearch }: { onResearch: (claims: ReviewClaim[]) => void }) {
  const [claims, setClaims] = useState(initial);
  return <ClaimReview claims={claims} onChange={setClaims} onBack={() => undefined} onResearch={() => onResearch(claims)} />;
}

describe("ClaimReview", () => {
  it("selects only checkable claims by default", () => {
    render(<Harness onResearch={() => undefined} />);
    expect(screen.getByLabelText("Research claim 1")).toBeChecked();
    expect(screen.getByLabelText("Research claim 2")).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Research 1 selected claim/ })).toBeEnabled();
  });

  it("edits a claim and passes the edited text to research (T18)", async () => {
    const user = userEvent.setup();
    const onResearch = vi.fn();
    render(<Harness onResearch={onResearch} />);
    await user.click(screen.getByRole("button", { name: "Edit claim 1" }));
    const box = screen.getByLabelText("Claim 1 text");
    await user.clear(box);
    await user.type(box, "The bridge reopened in 2021.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("The bridge reopened in 2021.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Research 1 selected claim/ }));
    expect(onResearch.mock.calls[0][0][0].text).toBe("The bridge reopened in 2021.");
  });

  it("does not allow saving an empty claim", async () => {
    const user = userEvent.setup();
    render(<Harness onResearch={() => undefined} />);
    await user.click(screen.getByRole("button", { name: "Edit claim 1" }));
    await user.clear(screen.getByLabelText("Claim 1 text"));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("removes claims and disables research when none are selected", async () => {
    const user = userEvent.setup();
    render(<Harness onResearch={() => undefined} />);
    await user.click(screen.getByRole("button", { name: "Remove claim 1" }));
    expect(screen.queryByText("The bridge opened in 2020.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Research 0 selected claims/ })).toBeDisabled();
  });

  it("shows an empty state when there are no claims", () => {
    render(<ClaimReview claims={[]} onChange={() => undefined} onBack={() => undefined} onResearch={() => undefined} />);
    expect(screen.getByText(/No claims were extracted/)).toBeInTheDocument();
  });
});
