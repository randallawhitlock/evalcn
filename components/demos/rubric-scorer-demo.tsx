"use client";

import { useId, useState } from "react";

import {
  RubricScorer,
  RubricScorerResult,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "@/registry/evalcn/ui/rubric-scorer";
import {
  invalidRubric,
  rubricFixtures,
  type RubricFixture,
} from "@/fixtures/rubrics";

const controlClass =
  "min-h-11 w-full rounded-md border border-input bg-card px-3 text-[0.9375rem]";

const secondaryButtonClass =
  "inline-flex min-h-11 items-center rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted";

function SyntheticNote() {
  return (
    <p className="max-w-[75ch] text-sm text-muted-foreground">
      <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
      The rubrics and the response are invented for this demo. Nothing here is
      real model output or a benchmark result.
    </p>
  );
}

/**
 * One scoring session with its own value and submitted decision. Parents key
 * it by fixture and reset count, so a new key starts it fresh.
 */
function ScoringRun({ fixture }: { fixture: RubricFixture }) {
  const [value, setValue] = useState<RubricScorerValue>({});
  const [decision, setDecision] = useState<RubricScorerDecision | null>(null);

  return (
    <div className="space-y-4">
      <RubricScorer
        rubric={fixture.rubric}
        prompt={fixture.response.prompt}
        response={{
          id: fixture.response.id,
          label: fixture.response.label,
          content: fixture.response.content,
        }}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          setDecision(null);
        }}
        onSubmit={setDecision}
      />

      <div className="space-y-2">
        {/* Always rendered, so screen readers announce the change. */}
        <p role="status" className="text-sm font-semibold">
          {decision && (
            <>
              Submitted. Your <code>onSubmit</code> handler received this
              decision:
            </>
          )}
        </p>

        {decision && (
          <pre className="rounded-lg border bg-muted p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
            {JSON.stringify(decision, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

export function RubricScorerDemo() {
  const selectId = useId();
  const [fixtureId, setFixtureId] = useState(rubricFixtures[0].id);
  const [resetCount, setResetCount] = useState(0);
  const fixture =
    rubricFixtures.find((item) => item.id === fixtureId) ?? rubricFixtures[0];

  return (
    <div className="space-y-6">
      <SyntheticNote />

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1 space-y-1.5">
          <label htmlFor={selectId} className="text-sm font-semibold">
            Rubric
          </label>
          <select
            id={selectId}
            className={controlClass}
            value={fixtureId}
            onChange={(event) => {
              setFixtureId(event.target.value);
              setResetCount((count) => count + 1);
            }}
          >
            {rubricFixtures.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => setResetCount((count) => count + 1)}
        >
          Reset
        </button>
      </div>

      <p className="max-w-[75ch] text-sm text-muted-foreground">
        {fixture.description}
      </p>

      <ScoringRun key={`${fixture.id}-${resetCount}`} fixture={fixture} />

      <section aria-labelledby={`${selectId}-result`} className="space-y-3">
        <h3 id={`${selectId}-result`} className="text-lg font-semibold">
          Read-only result
        </h3>
        <p className="max-w-[75ch] text-sm text-muted-foreground">
          A partly answered synthetic review, shown with{" "}
          <code>RubricScorerResult</code>. The result is marked provisional
          while a required criterion is unscored.
        </p>
        <RubricScorerResult
          rubric={fixture.rubric}
          value={fixture.partialValue}
          prompt={fixture.response.prompt}
          response={{
            id: fixture.response.id,
            label: fixture.response.label,
            content: fixture.response.content,
          }}
        />
      </section>

      <section aria-labelledby={`${selectId}-invalid`} className="space-y-3">
        <h3 id={`${selectId}-invalid`} className="text-lg font-semibold">
          An invalid rubric
        </h3>
        <p className="max-w-[75ch] text-sm text-muted-foreground">
          This rubric has <code>max</code> below <code>min</code> and a repeated
          id. The component lists every reason and renders no inputs. It never
          repairs the rubric.
        </p>
        <RubricScorer
          mode="embedded"
          rubric={invalidRubric}
          value={{}}
          onValueChange={() => undefined}
        />
      </section>
    </div>
  );
}
