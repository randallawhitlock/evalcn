import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { StrictMode, useLayoutEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  emptyWorkbenchDraft,
  getWorkbenchCompletion,
  getWorkbenchJudgment,
  HumanReviewWorkbench,
  type HumanReviewWorkbenchProps,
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
  revision: "r1",
  title: "Pair one",
  responseA: { id: "a1", content: "Alpha text", label: "Model Alpha" },
  responseB: { id: "b1", content: "Bravo text", label: "Model Bravo" },
  criteria: [{ id: "accuracy", label: "Accuracy" }],
};

const rubricItem: WorkbenchRubricItem = {
  kind: "rubric",
  id: "r1",
  revision: "r1",
  response: { id: "x1", content: "Rubric response" },
  rubric: {
    id: "quality",
    criteria: [
      { id: "clarity", kind: "numeric", label: "Clarity", min: 1, max: 5, direction: "higher-is-better" },
      { id: "source", kind: "boolean", label: "Cites a source", scores: { true: 1, false: 0 } },
    ],
  },
};

const allOptionalRubricItem: WorkbenchRubricItem = {
  kind: "rubric",
  id: "opt1",
  revision: "r1",
  response: { id: "ox1", content: "Optional rubric response" },
  rubric: {
    id: "notes",
    criteria: [
      { id: "flagged", kind: "boolean", label: "Anything to flag", scores: { true: 0, false: 1 }, required: false },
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

  it("rejects an empty or whitespace-only revision, and says why", () => {
    for (const revision of ["", "   ", "\n\t"]) {
      expect(getWorkbenchCompletion({ ...pair, revision }, completePairDraft)).toEqual({
        complete: false,
        message: "This item has no revision, so it can't be saved.",
      });
      expect(getWorkbenchCompletion({ ...rubricItem, revision }, completeRubricDraft)).toEqual({
        complete: false,
        message: "This item has no revision, so it can't be saved.",
      });
    }
    // Untyped data can leave it out altogether.
    const withoutRevision = { ...pair, revision: undefined } as unknown as WorkbenchItem;
    expect(getWorkbenchCompletion(withoutRevision, completePairDraft)).toEqual({
      complete: false,
      message: "This item has no revision, so it can't be saved.",
    });
    expect(getWorkbenchJudgment(withoutRevision, completePairDraft)).toBeNull();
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
  it("wraps getPairwiseDecision with the item id, revision and kind", () => {
    expect(getWorkbenchJudgment(pair, completePairDraft)).toEqual({
      itemId: pair.id,
      revision: "r1",
      kind: "pairwise",
      decision: getPairwiseDecision({
        ...(completePairDraft as Extract<WorkbenchDraft, { kind: "pairwise" }>),
        criteria: pair.criteria,
        responseA: pair.responseA,
        responseB: pair.responseB,
      }),
    });
  });

  it("wraps getRubricScorerDecision with the item id, revision and response id", () => {
    const judgment = getWorkbenchJudgment(rubricItem, completeRubricDraft);
    expect(judgment).toMatchObject({ itemId: rubricItem.id, revision: "r1", kind: "rubric" });
    expect(judgment?.decision).toMatchObject({
      responseId: rubricItem.response.id,
      rubricId: rubricItem.rubric.id,
    });
  });

  it("returns null while incomplete", () => {
    expect(getWorkbenchJudgment(pair, emptyWorkbenchDraft(pair))).toBeNull();
  });

  it("returns null for an item with an empty or whitespace-only revision, however complete the draft", () => {
    expect(getWorkbenchJudgment({ ...pair, revision: "" }, completePairDraft)).toBeNull();
    expect(getWorkbenchJudgment({ ...rubricItem, revision: "  " }, completeRubricDraft)).toBeNull();
  });
});

describe("completion and judgment helpers agree", () => {
  it("for an undefined draft, on a pair and on an all-optional rubric item", () => {
    for (const item of [pair, rubricItem, allOptionalRubricItem]) {
      expect(getWorkbenchJudgment(item, undefined) !== null).toBe(
        getWorkbenchCompletion(item, undefined).complete,
      );
    }
    expect(getWorkbenchCompletion(allOptionalRubricItem, undefined)).toEqual({ complete: true });
    expect(getWorkbenchJudgment(allOptionalRubricItem, undefined)).toMatchObject({
      itemId: "opt1",
      kind: "rubric",
    });
    expect(getWorkbenchJudgment(pair, undefined)).toBeNull();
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
  setActiveId: (id: string | null) => void;
  /** Called by the harness, to hand over its state setters. */
  connect: (setters: Pick<Recorder, "setItems" | "setActiveId">) => void;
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
  useLayoutEffect(() => recorder?.connect({ setItems, setActiveId }), [recorder]);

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
  const recorder: Recorder = {
    saves: [],
    setItems: () => undefined,
    setActiveId: () => undefined,
    connect: (setters) => void Object.assign(recorder, setters),
  };
  return recorder;
}

async function answerPair(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    within(screen.getByRole("radiogroup", { name: /Accuracy/ })).getByRole("radio", { name: /Prefer A/ }),
  );
  await user.click(
    within(screen.getByRole("radiogroup", { name: /Overall/ })).getByRole("radio", { name: /Prefer B/ }),
  );
}

function overallRadio(name: RegExp) {
  return within(screen.getByRole("radiogroup", { name: /Overall/ })).getByRole("radio", { name });
}

function accuracyRadio(name: RegExp) {
  return within(screen.getByRole("radiogroup", { name: /Accuracy/ })).getByRole("radio", { name });
}

function rubricRadio(group: RegExp, name: string | RegExp) {
  return within(screen.getByRole("group", { name: group })).getByRole("radio", { name });
}

/** Neither the pair's criterion nor its overall preference has an answer. */
function expectPairUnanswered() {
  for (const name of [/Prefer A/, /Prefer B/]) {
    expect(overallRadio(name)).not.toBeChecked();
    expect(accuracyRadio(name)).not.toBeChecked();
  }
}

/** Edits the pair, leaves it with Discard, and comes back to it. */
async function discardPairEdit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(overallRadio(/Prefer A/));
  await user.click(screen.getByRole("button", { name: "Next item" }));
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Discard changes" }));
  await screen.findByText("Rubric response");
  await user.click(screen.getByRole("button", { name: "Previous item" }));
}

describe("HumanReviewWorkbench", () => {
  it("renders the matching judgment component, in embedded mode, inside one form", () => {
    const { container } = render(<Harness />);
    expect(screen.getByRole("radiogroup", { name: /Overall/ })).toBeInTheDocument();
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
    expect(screen.queryByRole("radiogroup", { name: /Overall/ })).not.toBeInTheDocument();
  });

  it("saves an untouched item whose rubric has only optional criteria, and advances", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    const onError = vi.fn();
    const items = [allOptionalRubricItem, pair];
    function Host() {
      const [activeId, setActiveId] = useState<string | null>("opt1");
      const [statuses, setStatuses] = useState<ReviewStatuses>({});
      return (
        <HumanReviewWorkbench
          items={items}
          activeId={activeId}
          onActiveIdChange={(id) => setActiveId(id)}
          statuses={statuses}
          onError={onError}
          onSaveJudgment={async (judgment) => {
            recorder.saves.push(judgment);
            setStatuses((current) => ({ ...current, [judgment.itemId]: "completed" }));
          }}
        />
      );
    }
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(recorder.saves).toHaveLength(1));
    expect(recorder.saves[0]).toMatchObject({ itemId: "opt1", revision: "r1", kind: "rubric" });
    expect(recorder.saves[0]).toEqual({
      itemId: "opt1",
      revision: "r1",
      kind: "rubric",
      decision: {
        responseId: "ox1",
        rubricId: "notes",
        criteria: [
          { criterionId: "flagged", answer: { status: "unscored" }, normalized: null },
        ],
        aggregate: null,
      },
    });
    expect(await screen.findByText("Alpha text")).toBeInTheDocument();
    expect(screen.queryByText(/was not saved/)).not.toBeInTheDocument();
    expect(onError).not.toHaveBeenCalled();
    expect(recorder.saves).toHaveLength(1);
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
      within(screen.getByRole("radiogroup", { name: /Accuracy/ })).getByRole("radio", { name: /Prefer A/ }),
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
      within(screen.getByRole("radiogroup", { name: /Accuracy/ })).getByRole("radio", { name: /Prefer A/ }),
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

describe("HumanReviewWorkbench drafts and revisions", () => {
  const saveButton = () => screen.getByRole("button", { name: "Save and continue" });
  const pairIncomplete =
    "Item 1 is not complete: Accuracy and the overall preference still need an answer.";

  it("starts a pair over when its revision changes under the same ids, and never sends the old answer", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await answerPair(user);
    act(() =>
      recorder.setItems([
        {
          ...pair,
          revision: "r2",
          responseA: { ...pair.responseA, content: "Alpha, corrected" },
        },
        rubricItem,
      ]),
    );
    expect(await screen.findByText("Alpha, corrected")).toBeInTheDocument();
    expectPairUnanswered();
    await user.click(saveButton());
    expect(await screen.findByText(pairIncomplete)).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
    // Nothing is left to protect, so leaving doesn't ask.
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText("Rubric response")).toBeInTheDocument();
  });

  it("keeps the draft, its unsaved mark and its saved answers while ids and revisions stay the same", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(
      <StrictMode>
        <Harness recorder={recorder} />
      </StrictMode>,
    );
    await answerPair(user);
    await user.click(saveButton());
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    await user.click(overallRadio(/Prefer A/));

    // A new array with the same ids and revisions, as a refetch might give.
    act(() => recorder.setItems([{ ...pair }, { ...rubricItem }]));
    expect(overallRadio(/Prefer A/)).toBeChecked();
    expect(accuracyRadio(/Prefer A/)).toBeChecked();
    // Another item's new revision leaves this one alone.
    act(() => recorder.setItems([{ ...pair }, { ...rubricItem, revision: "r2" }]));
    expect(overallRadio(/Prefer A/)).toBeChecked();
    expect(accuracyRadio(/Prefer A/)).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(overallRadio(/Prefer B/)).toBeChecked();
    expect(accuracyRadio(/Prefer A/)).toBeChecked();
  });

  it("doesn't bring a draft back when the revision returns to the one it was made for", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await answerPair(user);
    act(() => recorder.setItems([{ ...pair, revision: "r2" }, rubricItem]));
    await waitFor(() => expect(overallRadio(/Prefer B/)).not.toBeChecked());
    act(() => recorder.setItems([{ ...pair }, rubricItem]));
    expectPairUnanswered();
    await user.click(saveButton());
    expect(await screen.findByText(pairIncomplete)).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });

  it("doesn't bring a draft back when its item leaves and returns with the same revision", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await answerPair(user);
    act(() => {
      recorder.setActiveId(rubricItem.id);
      recorder.setItems([rubricItem]);
    });
    expect(await screen.findByText("Rubric response")).toBeInTheDocument();
    act(() => recorder.setItems([pair, rubricItem]));
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expectPairUnanswered();
    await user.click(saveButton());
    expect(await screen.findByText(pairIncomplete)).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });

  it("discards to no answers after a revision change, never to the answers saved for the old revision", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness recorder={recorder} />);
    await answerPair(user);
    await user.click(saveButton());
    await screen.findByText("Rubric response");
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(overallRadio(/Prefer B/)).toBeChecked();

    act(() => recorder.setItems([{ ...pair, revision: "r2" }, rubricItem]));
    await waitFor(() => expect(overallRadio(/Prefer B/)).not.toBeChecked());
    expectPairUnanswered();
    await discardPairEdit(user);
    expectPairUnanswered();

    // Back on the revision they were saved for, they stay gone.
    act(() => recorder.setItems([{ ...pair }, rubricItem]));
    expectPairUnanswered();
    await discardPairEdit(user);
    expectPairUnanswered();
  });

  it("doesn't keep the answers of a save that resolves after the revision changed", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    const gate = deferred();
    const onSave = vi.fn().mockReturnValueOnce(gate.promise).mockResolvedValue(undefined);
    render(<Harness recorder={recorder} onSave={onSave} />);
    await answerPair(user);
    await user.click(saveButton());
    await waitFor(() => expect(recorder.saves).toHaveLength(1));
    act(() => recorder.setItems([{ ...pair, revision: "r2" }, rubricItem]));
    await act(async () => gate.resolve());
    expect(await screen.findByText("Rubric response")).toBeInTheDocument();

    // On r2 a record saved for r1 would be ignored anyway. Returning to r1
    // shows whether the late save wrote one.
    act(() => recorder.setItems([{ ...pair }, rubricItem]));
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expectPairUnanswered();
    await discardPairEdit(user);
    expectPairUnanswered();
  });

  it("doesn't keep the answers of a save that resolves after its item left and returned", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    const gate = deferred();
    const onSave = vi.fn().mockReturnValueOnce(gate.promise).mockResolvedValue(undefined);
    render(<Harness recorder={recorder} onSave={onSave} />);
    await answerPair(user);
    await user.click(saveButton());
    await waitFor(() => expect(recorder.saves).toHaveLength(1));
    act(() => {
      recorder.setActiveId(rubricItem.id);
      recorder.setItems([rubricItem]);
    });
    act(() => recorder.setItems([pair, rubricItem]));
    await act(async () => gate.resolve());

    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expectPairUnanswered();
    await discardPairEdit(user);
    expectPairUnanswered();
  });

  it("rejects an item with a whitespace-only revision, and says why", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness initialItems={[{ ...pair, revision: "  " }]} recorder={recorder} />);
    expect(screen.getByText("This item has no revision, so it can't be saved.")).toHaveAttribute(
      "role",
      "alert",
    );
    expect(screen.queryByRole("radiogroup", { name: /Overall/ })).not.toBeInTheDocument();
    await user.click(saveButton());
    expect(
      await screen.findByText(
        "Item 1 is not complete: This item has no revision, so it can't be saved.",
      ),
    ).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });

  it("sends each judgment with the revision of the item it was made for", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(
      <Harness
        initialItems={[
          { ...pair, revision: "pair-v7" },
          { ...rubricItem, revision: "rubric-v3" },
        ]}
        recorder={recorder}
      />,
    );
    await answerPair(user);
    await user.click(saveButton());
    await screen.findByText("Rubric response");
    await user.click(rubricRadio(/Clarity/, "4"));
    await user.click(rubricRadio(/Cites a source/, /^Yes/));
    await user.click(saveButton());
    await waitFor(() => expect(recorder.saves).toHaveLength(2));
    expect(
      recorder.saves.map(({ itemId, revision, kind }) => ({ itemId, revision, kind })),
    ).toEqual([
      { itemId: pair.id, revision: "pair-v7", kind: "pairwise" },
      { itemId: rubricItem.id, revision: "rubric-v3", kind: "rubric" },
    ]);
  });

  it("drops a rubric answer when a new revision widens its criterion, though the answer still fits", async () => {
    const user = userEvent.setup();
    const recorder = newRecorder();
    render(<Harness initialItems={[rubricItem]} recorder={recorder} />);
    await user.click(rubricRadio(/Clarity/, "4"));
    await user.click(rubricRadio(/Cites a source/, /^Yes/));

    // 4 of 1 to 5 is 75%; 4 of 1 to 10 is 33%. Same ids, so only the revision says so.
    const widened: WorkbenchRubricItem = {
      ...rubricItem,
      revision: "r2",
      rubric: {
        ...rubricItem.rubric,
        criteria: [
          { id: "clarity", kind: "numeric", label: "Clarity", min: 1, max: 10, direction: "higher-is-better" },
          { id: "source", kind: "boolean", label: "Cites a source", scores: { true: 1, false: 0 } },
        ],
      },
    };
    act(() => recorder.setItems([widened]));
    expect(await screen.findByRole("radio", { name: "10" })).toBeInTheDocument();
    expect(rubricRadio(/Clarity/, "4")).not.toBeChecked();
    expect(rubricRadio(/Cites a source/, /^Yes/)).not.toBeChecked();
    await user.click(saveButton());
    expect(
      await screen.findByText(
        "Item 1 is not complete: Clarity and Cites a source still need an answer.",
      ),
    ).toHaveAttribute("role", "alert");
    expect(recorder.saves).toHaveLength(0);
  });
});

describe("HumanReviewWorkbench with an item it can't take a judgment for", () => {
  it.each<[string, WorkbenchItem, string]>([
    ["no revision", { ...pair, revision: "" }, "This item has no revision, so it can't be saved."],
    [
      "an unsupported kind",
      { kind: "matrix", id: "m", revision: "r1" } as unknown as WorkbenchItem,
      "This item's kind isn't supported, so it can't be saved.",
    ],
  ])("shows one alert at a time for %s", async (_, item, problem) => {
    const user = userEvent.setup();
    render(<Harness initialItems={[item]} />);
    expect(screen.getByRole("alert")).toHaveTextContent(problem);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    // The queue repeats the reason beside the button. The item still shows it.
    expect(screen.getByRole("alert")).toHaveTextContent(`Item 1 is not complete: ${problem}`);
    expect(screen.getByText(problem)).toBeInTheDocument();
  });

  it("brings in a new alert for the next item, even with the same problem", async () => {
    const user = userEvent.setup();
    render(<Harness initialItems={[{ ...pair, revision: "" }, { ...rubricItem, revision: "" }]} />);
    const first = screen.getByRole("alert");
    await user.click(screen.getByRole("button", { name: "Next item" }));
    // Changing nothing in an alert that is already there announces nothing.
    expect(screen.getByRole("alert")).not.toBe(first);
    expect(screen.getByRole("alert")).toHaveTextContent(first.textContent ?? "");
  });
});

describe("HumanReviewWorkbench props for the components inside", () => {
  function Bench(props: Partial<HumanReviewWorkbenchProps>) {
    const [activeId, setActiveId] = useState<string | null>("p1");
    return (
      <HumanReviewWorkbench
        {...({
          items: [pair, rubricItem],
          activeId,
          onActiveIdChange: setActiveId,
          statuses: {},
          onSaveJudgment: () => undefined,
          ...props,
        } as HumanReviewWorkbenchProps)}
      />
    );
  }
  const save = () => screen.getByRole("button", { name: "Save and continue" });

  it("names the queue and styles its root", () => {
    const { container, rerender } = render(<Bench className="my-bench" />);
    expect(screen.getByRole("heading", { name: "Human review" })).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("my-bench");
    rerender(<Bench label="Batch 12" />);
    expect(screen.getByRole("heading", { name: "Batch 12" })).toBeInTheDocument();
  });

  it("shows an item's title and prompt", () => {
    const prompted = { ...pair, prompt: "Explain tides." };
    const { rerender } = render(<Bench items={[prompted]} />);
    expect(screen.getByRole("heading", { name: "Pair one" })).toBeInTheDocument();
    expect(screen.getByText("Explain tides.")).toBeInTheDocument();
    rerender(<Bench items={[{ ...rubricItem, prompt: "Cite a source." }]} activeId="r1" />);
    expect(screen.getByText("Cite a source.")).toBeInTheDocument();
  });

  it("marks differences only with showDiff", () => {
    const { container, rerender } = render(<Bench />);
    expect(container.querySelector("mark")).toBeNull();
    rerender(<Bench showDiff />);
    expect(container.querySelector("mark")).not.toBeNull();
  });

  it("asks for a rationale when the item requires one", async () => {
    const user = userEvent.setup();
    const onSaveJudgment = vi.fn();
    render(<Bench items={[{ ...pair, requireRationale: true }]} onSaveJudgment={onSaveJudgment} />);
    await answerPair(user);
    await user.click(save());
    expect(
      screen.getByText("Item 1 is not complete: The rationale still needs an answer."),
    ).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: /rationale/i }), "Clearer");
    await user.click(save());
    await waitFor(() =>
      expect(onSaveJudgment).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: "p1",
          decision: expect.objectContaining({ rationale: "Clearer" }),
        }),
      ),
    );
  });

  it.each(["disabled", "submitting"] as const)("turns the answers and save off while %s", (prop) => {
    const { rerender } = render(<Bench />);
    expect(overallRadio(/Prefer A/)).toBeEnabled();
    rerender(<Bench {...{ [prop]: true }} />);
    expect(overallRadio(/Prefer A/)).toBeDisabled();
    expect(save()).toBeDisabled();
    rerender(<Bench {...{ [prop]: true }} activeId="r1" />);
    expect(rubricRadio(/Clarity/, /^4/)).toBeDisabled();
  });

  it("reports a failed save with the error and the item's id", async () => {
    const user = userEvent.setup();
    const error = new Error("offline");
    const onError = vi.fn();
    render(<Bench onSaveJudgment={() => Promise.reject(error)} onError={onError} />);
    await answerPair(user);
    await user.click(save());
    await waitFor(() => expect(onError).toHaveBeenCalledExactlyOnceWith(error, "p1"));
    expect(screen.getByText("Alpha text")).toBeInTheDocument();
  });

  it("offers skip and flag only with their handlers", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Bench />);
    expect(screen.queryByRole("button", { name: "Skip item" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /flag/i })).not.toBeInTheDocument();

    const onSkip = vi.fn();
    const onFlaggedChange = vi.fn();
    rerender(<Bench onSkip={onSkip} flagged={[]} onFlaggedChange={onFlaggedChange} />);
    await user.click(screen.getByRole("button", { name: /flag/i }));
    expect(onFlaggedChange).toHaveBeenCalledExactlyOnceWith("p1", true);
    await user.click(screen.getByRole("button", { name: "Skip item" }));
    expect(onSkip).toHaveBeenCalledExactlyOnceWith("p1");
  });

  it("takes shortcuts, and reports an undo", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const { rerender } = render(<Bench onUndo={onUndo} />);
    const next = () => screen.getByRole("button", { name: "Next item" });
    expect(next()).not.toHaveAttribute("aria-keyshortcuts");
    rerender(<Bench onUndo={onUndo} shortcuts={{ next: "x", undo: "z" }} />);
    expect(next()).toHaveAttribute("aria-keyshortcuts", "X");
    next().focus();
    await user.keyboard("x");
    expect(screen.getByText("Rubric response")).toBeInTheDocument();
    await user.keyboard("z");
    expect(screen.getByText("Alpha text")).toBeInTheDocument();
    expect(onUndo).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ itemId: "p1" }));
  });
});

describe("HumanReviewWorkbench focus when an item's content is replaced", () => {
  it("moves focus from the replaced field to the item, never to the page", () => {
    const props = {
      activeId: rubricItem.id,
      onActiveIdChange: vi.fn(),
      statuses: {},
      onSaveJudgment: vi.fn(),
    };
    const { rerender } = render(<HumanReviewWorkbench {...props} items={[rubricItem]} />);
    const rationale = () => screen.getByRole("textbox", { name: /Rationale for Clarity/ });
    act(() => rationale().focus());
    rerender(<HumanReviewWorkbench {...props} items={[{ ...rubricItem, revision: "r2" }]} />);
    expect(rationale()).not.toHaveFocus();
    expect(screen.getByRole("region", { name: /Item 1 of 1$/ })).toHaveFocus();
  });
});

describe("HumanReviewWorkbench with a missing criterion", () => {
  it("shows why the rubric can't be used instead of crashing", () => {
    const item = {
      ...rubricItem,
      rubric: { id: "quality", criteria: [null] },
    } as unknown as WorkbenchRubricItem;
    render(
      <HumanReviewWorkbench
        items={[item]}
        activeId={item.id}
        onActiveIdChange={vi.fn()}
        statuses={{}}
        onSaveJudgment={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("This rubric cannot be used.");
  });
});
