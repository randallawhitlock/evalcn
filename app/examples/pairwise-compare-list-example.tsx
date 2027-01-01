"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";

import {
  PairwiseCompare,
  getPairwiseCompletion,
  getPairwiseDecision,
  type CompareResponse,
  type PairwiseCriterion,
  type PairwiseDecision,
  type PairwiseMissingField,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";
import { useHydrated } from "./use-hydrated";

export interface ExampleListPair {
  id: string;
  title: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria: readonly PairwiseCriterion[];
}

export interface PairwiseCompareListExampleProps {
  pairs: readonly ExampleListPair[];
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
}

interface Answers {
  value: Preference | null;
  rationale: string;
  criteriaValues: Readonly<Record<string, Preference | null>>;
}

const noAnswers: Answers = { value: null, rationale: "", criteriaValues: {} };

function describeMissing(
  pair: ExampleListPair,
  field: PairwiseMissingField
): string {
  if (field === "overall") return "Overall";
  if (field === "rationale") return "Rationale";

  const criterionId = field.slice("criterion:".length);
  return (
    pair.criteria.find((criterion) => criterion.id === criterionId)?.label ??
    criterionId
  );
}

/**
 * Controlled host for several embedded Pairwise Compare instances in one
 * parent form, as a consumer listing many pairs would build it. Submit all
 * validates with getPairwiseCompletion, builds decisions with
 * getPairwiseDecision and prints them as JSON for tests to read.
 */
export function PairwiseCompareListExample({
  pairs,
  width,
}: PairwiseCompareListExampleProps) {
  const id = useId();
  const [answers, setAnswers] = useState<Readonly<Record<string, Answers>>>(
    {}
  );
  const [showValidation, setShowValidation] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [submitted, setSubmitted] = useState<
    readonly PairwiseDecision[] | null
  >(null);
  const items = useRef(new Map<string, HTMLElement>());

  // Lets tests wait for hydration before they interact with the controls.
  const hydrated = useHydrated();

  const answersFor = (pair: ExampleListPair) => answers[pair.id] ?? noAnswers;

  function update(pair: ExampleListPair, change: Partial<Answers>) {
    setAnswers((latest) => ({
      ...latest,
      [pair.id]: { ...(latest[pair.id] ?? noAnswers), ...change },
    }));
    setSubmitted(null);
  }

  const incomplete = pairs
    .map((pair) => ({
      pair,
      completion: getPairwiseCompletion({
        ...answersFor(pair),
        criteria: pair.criteria,
      }),
    }))
    .filter(({ completion }) => !completion.complete);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (incomplete.length > 0) {
      flushSync(() => {
        setShowValidation(true);
        setAttempt((count) => count + 1);
        setSubmitted(null);
      });

      // The first radio of the first invalid group, or the rationale.
      const item = items.current.get(incomplete[0].pair.id);
      const invalid = item?.querySelector('[aria-invalid="true"]');
      const target =
        invalid instanceof HTMLTextAreaElement
          ? invalid
          : invalid?.querySelector<HTMLInputElement>("input:not(:disabled)");
      (target ?? item)?.focus();
      return;
    }

    setShowValidation(false);
    setAttempt(0);
    setSubmitted(
      pairs
        .map((pair) =>
          getPairwiseDecision({
            ...answersFor(pair),
            criteria: pair.criteria,
            responseA: pair.responseA,
            responseB: pair.responseB,
          })
        )
        .filter((decision) => decision !== null)
    );
  }

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={
          width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }
        }
      >
        <form
          method="dialog"
          noValidate
          aria-label="Comparisons"
          onSubmit={handleSubmit}
          className="space-y-6"
        >
          <ol className="space-y-6">
            {pairs.map((pair) => {
              const current = answersFor(pair);

              return (
                <li
                  key={pair.id}
                  // Not from useId: links find it by id, and React can change a useId
                  // between the server and the browser (react/react#38049).
                  id={`comparison-${pair.id}`}
                  tabIndex={-1}
                  ref={(node) => {
                    if (node) items.current.set(pair.id, node);
                    else items.current.delete(pair.id);
                  }}
                >
                  <PairwiseCompare
                    mode="embedded"
                    title={pair.title}
                    prompt={pair.prompt}
                    responseA={pair.responseA}
                    responseB={pair.responseB}
                    criteria={pair.criteria}
                    criteriaValues={current.criteriaValues}
                    onCriteriaValuesChange={(criteriaValues) =>
                      update(pair, { criteriaValues })
                    }
                    value={current.value}
                    onValueChange={(value) => update(pair, { value })}
                    rationale={current.rationale}
                    onRationaleChange={(rationale) =>
                      update(pair, { rationale })
                    }
                    showValidation={showValidation}
                  />
                </li>
              );
            })}
          </ol>

          {attempt > 0 && incomplete.length > 0 && (
            <div
              role="group"
              aria-labelledby={`${id}-summary`}
              className="space-y-2 rounded-lg border-2 border-destructive p-4"
            >
              <p
                key={attempt}
                id={`${id}-summary`}
                role="alert"
                className="font-semibold"
              >
                {incomplete.length === 1
                  ? "1 comparison still needs answers."
                  : `${incomplete.length} comparisons still need answers.`}
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {incomplete.map(({ pair, completion }) => (
                  <li key={pair.id}>
                    <a
                      href={`#comparison-${pair.id}`}
                      className="font-semibold underline"
                    >
                      {pair.title}
                    </a>
                    :{" "}
                    {completion.missing
                      .map((field) => describeMissing(pair, field))
                      .join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="submit"
            className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Submit all
          </button>
        </form>
      </div>

      <h2 className="mt-6 text-sm font-medium">Last submitted decisions</h2>

      <pre
        data-testid="submitted"
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(submitted, null, 2)}
      </pre>
    </>
  );
}
