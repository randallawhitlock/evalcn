"use client";

import { useId, useState } from "react";

import {
  PairwiseCompare,
  type PairwiseDecision,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";

import {
  fixtureMetadata,
  pairwiseFixtures,
  type PairwiseFixture,
} from "../../fixtures/evaluations";

function CaseDemo({
  fixture,
}: {
  fixture: PairwiseFixture;
}) {
  const [preference, setPreference] =
    useState<Preference | null>(null);

  const [rationale, setRationale] = useState("");
  const [blind, setBlind] = useState(true);
  const [showDiff, setShowDiff] = useState(false);

  const [decision, setDecision] =
    useState<PairwiseDecision | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={blind}
            onChange={(event) =>
              setBlind(event.target.checked)
            }
          />
          Blind comparison
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showDiff}
            onChange={(event) =>
              setShowDiff(event.target.checked)
            }
          />
          Show differences
        </label>
      </div>

      <PairwiseCompare
        prompt={fixture.testCase.prompt}
        responseA={fixture.responseA}
        responseB={fixture.responseB}
        value={preference}
        onValueChange={(nextValue) => {
          setPreference(nextValue);
          setDecision(null);
        }}
        rationale={rationale}
        onRationaleChange={(nextValue) => {
          setRationale(nextValue);
          setDecision(null);
        }}
        onSubmit={setDecision}
        blind={blind}
        showDiff={showDiff}
      />

      {decision && (
        <section
          aria-label="Evaluation result"
          className="space-y-3 rounded-lg border bg-muted/30 p-4"
        >
          <p role="status" className="text-sm font-medium">
            Evaluation recorded for this demo session.
          </p>

          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
            {JSON.stringify(decision, null, 2)}
          </pre>

          <button
            type="button"
            className="rounded-md border px-3 py-2 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
              setPreference(null);
              setRationale("");
              setDecision(null);
            }}
          >
            Reset evaluation
          </button>
        </section>
      )}
    </div>
  );
}

export function PairwiseCompareDemo() {
  const selectId = useId();
  const [fixtureId, setFixtureId] = useState<string>(
    pairwiseFixtures[0].id
  );

  const fixture =
    pairwiseFixtures.find(
      (item) => item.id === fixtureId
    ) ?? pairwiseFixtures[0];

  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">
          Synthetic demonstration dataset · v
          {fixtureMetadata.datasetVersion}
        </p>

        <label
          htmlFor={selectId}
          className="block text-sm font-medium"
        >
          Evaluation example
        </label>

        <select
          id={selectId}
          value={fixtureId}
          onChange={(event) =>
            setFixtureId(event.target.value)
          }
          className="w-full rounded-md border bg-background p-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pairwiseFixtures.map((item) => (
            <option key={item.id} value={item.id}>
              {item.testCase.category} — {item.testCase.id}
            </option>
          ))}
        </select>
      </div>

      <CaseDemo
        key={fixture.id}
        fixture={fixture}
      />
    </section>
  );
}
