import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  emptyWorkbenchDraft,
  getWorkbenchCompletion,
  getWorkbenchJudgment,
  HumanReviewWorkbench,
  type WorkbenchDraft,
  type WorkbenchItem,
  type WorkbenchJudgment,
  type WorkbenchPairItem,
  type WorkbenchRubricItem,
} from "../../registry/evalcn/ui/human-review-workbench";
import { HumanReviewWorkbenchDemo } from "../../components/demos/human-review-workbench-demo";
import { getPairwiseDecision } from "../../registry/evalcn/ui/pairwise-compare";
import type { ReviewStatuses } from "../../registry/evalcn/ui/review-queue";

const pair: WorkbenchPairItem = {
  kind: "pairwise",
  id: "p1",
  title: "Pair one",
  responseA: { id: "a1", content: "Alpha text", label: "Model Alpha" },
  responseB: { id: "b1", content: "Bravo text", label: "Model Bravo" },
  criteria: [{ id: "accuracy", label: "Accuracy" }],
};

const rubricItem: WorkbenchRubricItem = {
  kind: "rubric",
  id: "r1",
  response: { id: "x1", content: "Rubric response" },
  rubric: {
    id: "quality",
    criteria: [
      { id: "clarity", kind: "numeric", label: "Clarity", min: 1, max: 5, direction: "higher-is-better" },
      { id: "source", kind: "boolean", label: "Cites a source", scores: { true: 1, false: 0 } },
    ],
  },
};

const duplicateCriteriaPair: WorkbenchPairItem = {
  ...pair,
  criteria: [
    { id: "accuracy", label: "Accuracy" },
    { id: "accuracy", label: "Accuracy again" },
  ],
};

const invalidRubricItem: WorkbenchRubricItem = {
  ...rubricItem,
  rubric: {
    id: "bad",
    criteria: [
      { id: "clarity", kind: "numeric", label: "Clarity", min: 3, max: 3, direction: "higher-is-better" },
    ],
  },
};

const completePairDraft: WorkbenchDraft = {
  kind: "pairwise",
  value: "a",
  rationale: "",
  criteriaValues: { accuracy: "b" },
};

const completeRubricDraft: WorkbenchDraft = {
  kind: "rubric",
  value: {
    clarity: { answer: { status: "scored", value: 4 }, rationale: "" },
    source: { answer: { status: "scored", value: true }, rationale: "" },
  },
};

describe("getWorkbenchCompletion", () => {
  it("names every missing pair answer in order", () => {
    expect(getWorkbenchCompletion({ ...pair, requireRationale: true }, undefined)).toEqual({
      complete: false,
      message: "Accuracy, the overall preference and the rationale still need an answer.",
    });
  });

  it("uses the singular for one missing answer", () => {
    const draft = { kind: "pairwise", value: null, rationale: "", criteriaValues: { accuracy: "a" } } as const;
    expect(getWorkbenchCompletion(pair, draft)).toEqual({
      complete: false,
      message: "The overall preference still needs an answer.",
    });
  });

  it("names unscored required rubric criteria by label", () => {
    expect(getWorkbenchCompletion(rubricItem, undefined)).toEqual({
      complete: false,
      message: "Clarity and Cites a source still need an answer.",
    });
  });

  it("rejects invalid pair criteria and an invalid rubric", () => {
    expect(getWorkbenchCompletion(duplicateCriteriaPair, undefined).complete).toBe(false);
    expect(getWorkbenchCompletion(duplicateCriteriaPair, undefined)).toMatchObject({
      message: "This pair's criteria are invalid, so it can't be saved.",
    });
    expect(getWorkbenchCompletion(invalidRubricItem, undefined)).toMatchObject({
      message: "This rubric is invalid, so it can't be saved.",
    });
  });

  it("treats a draft of the other kind as no draft", () => {
    expect(getWorkbenchCompletion(rubricItem, completePairDraft).complete).toBe(false);
    expect(getWorkbenchJudgment(rubricItem, completePairDraft)).toBeNull();
  });

  it("reports answers that don't fit the rubric and an unsupported kind", () => {
    const outOfRange: WorkbenchDraft = {
      kind: "rubric",
      value: { ...completeRubricDraft.value, clarity: { answer: { status: "scored", value: 9 }, rationale: "" } },
    };
    expect(getWorkbenchCompletion(rubricItem, outOfRange)).toEqual({
      complete: false,
      message: "Some answers don't fit this rubric. Change them to save.",
    });
    const unknown = { kind: "matrix", id: "m" } as unknown as WorkbenchItem;
    expect(getWorkbenchCompletion(unknown, undefined)).toEqual({
      complete: false,
      message: "This item's kind isn't supported, so it can't be saved.",
    });
  });
});

describe("getWorkbenchJudgment", () => {
  it("wraps getPairwiseDecision with the item id and kind", () => {
    expect(getWorkbenchJudgment(pair, completePairDraft)).toEqual({
      itemId: pair.id,
      kind: "pairwise",
      decision: getPairwiseDecision({
        ...(completePairDraft as Extract<WorkbenchDraft, { kind: "pairwise" }>),
        criteria: pair.criteria,
        responseA: pair.responseA,
        responseB: pair.responseB,
      }),
    });
  });

  it("wraps getRubricScorerDecision with the response id", () => {
    const judgment = getWorkbenchJudgment(rubricItem, completeRubricDraft);
    expect(judgment).toMatchObject({ itemId: rubricItem.id, kind: "rubric" });
    expect(judgment?.decision).toMatchObject({
      responseId: rubricItem.response.id,
      rubricId: rubricItem.rubric.id,
    });
  });

  it("returns null while incomplete", () => {
    expect(getWorkbenchJudgment(pair, emptyWorkbenchDraft(pair))).toBeNull();
  });
});

function deferred() {
  let resolve: () => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

interface Recorder {
  saves: WorkbenchJudgment[];
  setItems: (items: readonly WorkbenchItem[]) => void;
}

function Harness({
  initialItems = [pair, rubricItem],
  onSave = () => undefined,
  recorder,
  blind,
}: {
  initialItems?: readonly WorkbenchItem[];
  onSave?: (judgment: WorkbenchJudgment) => void | Promise<void>;
  recorder?: Recorder;
  blind?: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [activeId, setActiveId] = useState<string | null>(initialItems[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [flagged, setFlagged] = useState<readonly string[]>([]);
  if (recorder) recorder.setItems = setItems;

  return (
    <HumanReviewWorkbench
      items={items}
      activeId={activeId}
      onActiveIdChange={(id) => setActiveId(id)}
      statuses={statuses}
      blind={blind}
      flagged={flagged}
      onFlaggedChange={(id, next) =>
        setFlagged((current) => (next ? [...current, id] : current.filter((f) => f !== id)))
      }
      onSkip={() => undefined}
      onSaveJudgment={async (judgment) => {
        recorder?.saves.push(judgment);
        await onSave(judgment);
        setStatuses((current) => ({ ...current, [judgment.itemId]: "completed" }));
      }}
    />
  );
}

function newRecorder(): Recorder {
  return { saves: [], setItems: () => undefined };
}

async function answerPair(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    within(screen.getByRole("group", { name: /Accuracy/ })).getByRole("radio", { name: /Prefer A/ }),
  );
  await user.click(
    within(screen.getByRole("group", { name: /Overall/ })).getByRole("radio", { name: /Prefer B/ }),
  );
}

function overallRadio(name: RegExp) {
  return within(screen.getByRole("group", { name: /Overall/ })).getByRole("radio", { name });
}

describe("HumanReviewWorkbench", () => {
  it("renders the matching judgment component, in embedded mode, inside one form", () => {
    const { container } = render(<Harness />);
    expect(screen.getByRole("group", { name: /Overall/ })).toBeInTheDocument();
    expect(container.querySelectorAll("form")).toHaveLength(1);
    const submits = container.querySelectorAll('button[type="submit"]');
    expect(submits).toHaveLength(1);
    expect(submits[0]).toHaveAccessibleName("Save and continue");
  });

  it("blocks an incomplete item with the helper's message", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(
      await screen.findByText(
        "Item 1 is not complete: Accuracy and the overall preference still need an answer.",
      ),
    ).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });

  it("sends the judgment for the item it was started for and advances", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await answerPair(user);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(recorder.saves).toHaveLength(1));
    expect(recorder.saves[0]).toEqual(
      getWorkbenchJudgment(pair, {
        kind: "pairwise",
        value: "b",
        rationale: "",
        criteriaValues: { accuracy: "a" },
      }),
    );
    expect(await screen.findByText("Rubric response")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /Overall/ })).not.toBeInTheDocument();
  });

  it("keeps the draft and the active item when the save is rejected, and sends the same judgment again", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    const onSave = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    render(<Harness recorder={recorder} onSave={onSave} />);
    await answerPair(user);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(await screen.findByText(/^Item 1 was not saved\./)).toHaveAttribute("role", "alert");
    expect(overallRadio(/Prefer B/)).toBeChecked();
    expect(screen.getByText("Alpha text")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(recorder.saves).toHaveLength(2));
    expect(recorder.saves[1]).toEqual(recorder.saves[0]);
  });

  it("asks before leaving an unsaved draft, never while that item is saving, and Discard clears the draft", async () => {
    const user = userEvent.setup();
    const gate = deferred();
    const onSave = vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(gate.promise);
    render(<Harness onSave={onSave} />);
    await user.click(overallRadio(/Prefer A/));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(await screen.findByText("Rubric response")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(overallRadio(/Prefer A/)).not.toBeChecked();
    expect(overallRadio(/Prefer B/)).not.toBeChecked();

    // The first save resolves at once and moves on; come back for the second.
    await answerPair(user);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    // Change the answer, save with a pending promise, then leave while in flight.
    await user.click(overallRadio(/Prefer A/));
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await act(async () => gate.resolve());
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(overallRadio(/Prefer A/)).toBeChecked();
  });

  it("restores the last saved answers on Discard, and doesn't ask again", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await answerPair(user);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    await user.click(overallRadio(/Prefer A/));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(overallRadio(/Prefer B/)).toBeChecked();
    expect(
      within(screen.getByRole("group", { name: /Accuracy/ })).getByRole("radio", { name: /Prefer A/ }),
    ).toBeChecked();
    expect(screen.getAllByText(/1 of 2 completed/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText("Rubric response")).toBeInTheDocument();
  });

  it("does not ask after a successful save", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await answerPair(user);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText("Rubric response")).toBeInTheDocument();
  });

  it("ignores a stale draft when an item changes kind under the same id", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    const x: WorkbenchPairItem = { ...pair, id: "x" };
    render(<Harness initialItems={[x]} recorder={recorder} />);
    await answerPair(user);
    act(() => recorder.setItems([{ ...rubricItem, id: "x" }]));
    expect(await screen.findByText("Rubric response")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(
      await screen.findByText(
        "Item 1 is not complete: Clarity and Cites a source still need an answer.",
      ),
    ).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });

  it("starts a pair over when its responses change under the same id, and never sends the old answers", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await answerPair(user);
    act(() =>
      recorder.setItems([
        {
          ...pair,
          responseA: { id: "a2", content: "Alpha two" },
          responseB: { id: "b2", content: "Bravo two" },
        },
        rubricItem,
      ]),
    );
    expect(await screen.findByText("Alpha two")).toBeInTheDocument();
    expect(overallRadio(/Prefer B/)).not.toBeChecked();
    expect(
      within(screen.getByRole("group", { name: /Accuracy/ })).getByRole("radio", { name: /Prefer A/ }),
    ).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(
      await screen.findByText(
        "Item 1 is not complete: Accuracy and the overall preference still need an answer.",
      ),
    ).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });

  it("starts a rubric item over when its rubric loses a criterion, and saves it once answered", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    const withTone: WorkbenchRubricItem = {
      ...rubricItem,
      rubric: {
        ...rubricItem.rubric,
        criteria: [
          ...rubricItem.rubric.criteria,
          { id: "tone", kind: "boolean", label: "Polite tone", scores: { true: 1, false: 0 } },
        ],
      },
    };
    const rubricRadio = (group: RegExp, name: string | RegExp) =>
      within(screen.getByRole("group", { name: group })).getByRole("radio", { name });
    render(<Harness initialItems={[withTone]} recorder={recorder} />);
    await user.click(rubricRadio(/Clarity/, "4"));
    await user.click(rubricRadio(/Cites a source/, /^Yes/));
    await user.click(rubricRadio(/Polite tone/, /^Yes/));

    act(() => recorder.setItems([rubricItem]));
    await waitFor(() =>
      expect(screen.queryByRole("group", { name: /Polite tone/ })).not.toBeInTheDocument(),
    );
    expect(rubricRadio(/Clarity/, "4")).not.toBeChecked();
    expect(rubricRadio(/Cites a source/, /^Yes/)).not.toBeChecked();

    await user.click(rubricRadio(/Clarity/, "4"));
    await user.click(rubricRadio(/Cites a source/, /^Yes/));
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(recorder.saves).toHaveLength(1));
    const saved = recorder.saves[0];
    expect(saved).toMatchObject({ itemId: rubricItem.id, kind: "rubric" });
    expect(saved?.kind === "rubric" && saved.decision.criteria.map((c) => c.criterionId)).toEqual([
      "clarity",
      "source",
    ]);
  });

  it("hides response labels when blind", () => {
    render(<Harness blind />);
    expect(screen.queryByText("Model Alpha")).not.toBeInTheDocument();
    expect(screen.queryByText("Model Bravo")).not.toBeInTheDocument();
  });

  it("hides a rubric item's response label when blind, without changing the item", () => {
    const labelled: WorkbenchRubricItem = {
      ...rubricItem,
      response: { ...rubricItem.response, label: "Model Alpha" },
    };
    const { unmount } = render(<Harness initialItems={[labelled]} blind />);
    expect(screen.queryByText("Model Alpha")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Response" })).toBeInTheDocument();
    expect(labelled.response.label).toBe("Model Alpha");
    unmount();

    render(<Harness initialItems={[labelled]} />);
    expect(screen.getByRole("heading", { name: "Model Alpha" })).toBeInTheDocument();
  });

  it("shows an unsupported kind as an alert", () => {
    const unknown = { kind: "matrix", id: "m" } as unknown as WorkbenchItem;
    render(<Harness initialItems={[unknown]} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This item's kind isn't supported, so it can't be saved.",
    );
  });

  it("has no axe violations", async () => {
    const { container } = render(<Harness />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders the docs demo on synthetic items, saying they are synthetic", () => {
    render(<HumanReviewWorkbenchDemo />);
    expect(screen.getByText(/synthetic/i, { selector: "p strong" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeInTheDocument();
  });
});
