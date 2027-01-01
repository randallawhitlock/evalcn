import { act } from "@testing-library/react";
import { useSyncExternalStore, type ReactElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConfidenceRating } from "../../registry/evalcn/ui/confidence-rating";
import { HumanReviewWorkbench } from "../../registry/evalcn/ui/human-review-workbench";
import { PairwiseCompare } from "../../registry/evalcn/ui/pairwise-compare";
import { RubricBuilder } from "../../registry/evalcn/ui/rubric-builder";
import { newCriterionDraft } from "../../registry/evalcn/ui/rubric-builder-state";
import { RubricScorer } from "../../registry/evalcn/ui/rubric-scorer";

// What the docs say about input on a server-rendered page before React has
// loaded: it is never reported, and `disabled` until then rules it out.

interface Props {
  disabled: boolean;
  onChange: (next: unknown) => void;
}

const responses = {
  responseA: { id: "a", content: "1990" },
  responseB: { id: "b", content: "1991" },
};

const components: [string, (props: Props) => ReactElement][] = [
  [
    "Pairwise Compare",
    ({ disabled, onChange }) => (
      <PairwiseCompare
        mode="embedded"
        {...responses}
        value={null}
        onValueChange={onChange}
        rationale=""
        onRationaleChange={onChange}
        disabled={disabled}
      />
    ),
  ],
  [
    "Rubric Scorer",
    ({ disabled, onChange }) => (
      <RubricScorer
        mode="embedded"
        rubric={{
          id: "quality",
          criteria: [
            { id: "words", kind: "numeric", label: "Words", min: 0, max: 1000, direction: "higher-is-better" },
            { id: "source", kind: "boolean", label: "Cites a source" },
          ],
        }}
        value={{}}
        onValueChange={onChange}
        disabled={disabled}
      />
    ),
  ],
  [
    "Confidence Rating",
    ({ disabled, onChange }) => (
      <ConfidenceRating
        mode="embedded"
        value={{ level: null, reason: "" }}
        onValueChange={onChange}
        reason="optional"
        disabled={disabled}
      />
    ),
  ],
  [
    "Rubric Builder",
    ({ disabled, onChange }) => (
      <RubricBuilder
        mode="embedded"
        value={{ id: "", label: "", criteria: [{ ...newCriterionDraft("boolean"), key: "one" }] }}
        onValueChange={onChange}
        disabled={disabled}
      />
    ),
  ],
  [
    "Human Review Workbench",
    ({ disabled, onChange }) => (
      <HumanReviewWorkbench
        items={[{ kind: "pairwise", id: "one", revision: "1", ...responses }]}
        activeId="one"
        onActiveIdChange={onChange}
        statuses={{}}
        onSaveJudgment={onChange}
        disabled={disabled}
      />
    ),
  ],
];

const subscribe = () => () => {};
/** As the docs give it. */
function useLoaded() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

let root: Root | null = null;
let page: HTMLElement;

beforeEach(() => {
  page = document.createElement("div");
  document.body.append(page);
  // React says so when the ids differ, and React 18 warns about any
  // useLayoutEffect on the server.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  page.remove();
  vi.restoreAllMocks();
});

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const fields = () => [...page.querySelectorAll<Field>("input, textarea, select")];
const isChoice = (field: Field): field is HTMLInputElement =>
  field.type === "radio" || field.type === "checkbox";
/** What a person sees in each field. */
const shown = () => fields().map((field) => (isChoice(field) ? field.checked : field.value));

/** Puts something else in every field, as a person or the browser would. */
function fillIn() {
  for (const field of fields()) {
    if (isChoice(field)) field.checked = field.type === "radio" || !field.checked;
    else if (field instanceof HTMLSelectElement) {
      field.selectedIndex = (field.selectedIndex + 1) % field.options.length;
    } else field.value = field.type === "number" ? "7" : "early";
  }
}

describe.each(components)("%s, before React has loaded", (_, render) => {
  it.each(["same", "other"])("reports nothing it was given then, browser ids: %s", async (prefix) => {
    const onChange = vi.fn();
    function App() {
      return render({ disabled: false, onChange });
    }
    page.innerHTML = renderToString(<App />, { identifierPrefix: "same" });
    const before = shown();
    fillIn();
    expect(shown()).not.toEqual(before);

    await act(async () => {
      root = hydrateRoot(page, <App />, { identifierPrefix: prefix });
    });
    // Any update will do.
    await act(async () => root?.render(<App />));

    expect(onChange).not.toHaveBeenCalled();
    expect(shown()).toEqual(before);
  });

  it("takes no input until then with disabled, and all of it after", async () => {
    function App() {
      const loaded = useLoaded();
      return render({ disabled: !loaded, onChange: () => {} });
    }
    page.innerHTML = renderToString(<App />);
    const open = () => fields().filter((field) => !field.matches(":disabled, [readonly]"));
    expect(open()).toEqual([]);

    // React 18's warning about useLayoutEffect on the server mentions hydration.
    vi.mocked(console.error).mockClear();
    await act(async () => {
      root = hydrateRoot(page, <App />);
    });
    expect(open()).toEqual(fields());
    expect(open()).not.toEqual([]);
    const messages = vi.mocked(console.error).mock.calls.map(([message]) => String(message));
    expect(messages.filter((message) => /hydrat|did not match/i.test(message))).toEqual([]);
  });
});
