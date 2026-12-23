"use client";

import { useState } from "react";

import {
  RubricBuilder,
  rubricToBuilderValue,
  type RubricBuilderValue,
} from "@/registry/evalcn/ui/rubric-builder";
import {
  RubricScorer,
  type Rubric,
  type RubricScorerValue,
} from "@/registry/evalcn/ui/rubric-scorer";
import {
  existingRubricFixture,
  fakeRubricTest,
  rubricBuilderMetadata,
  rubricTestSamples,
} from "@/fixtures/rubric-builder";

/** The saved rubric in use, the way a reviewer would see it. A new save starts it fresh. */
function SavedRubricInUse({ rubric }: { rubric: Rubric }) {
  const [value, setValue] = useState<RubricScorerValue>({});
  const sample = rubricTestSamples[0];
  return (
    <RubricScorer
      mode="embedded"
      // A test result in the builder is a region named by the rubric's label. This one is named apart.
      rubric={{ ...rubric, label: `${rubric.label ?? "Saved rubric"}, in use` }}
      prompt="Where is my refund?"
      response={{ id: sample.id, label: sample.label, content: sample.content }}
      value={value}
      onValueChange={setValue}
    />
  );
}

export function RubricBuilderDemo() {
  const [value, setValue] = useState<RubricBuilderValue>(() =>
    rubricToBuilderValue(existingRubricFixture),
  );
  const [saved, setSaved] = useState<{ rubric: Rubric; count: number }>({
    rubric: existingRubricFixture,
    count: 0,
  });

  return (
    <div className="space-y-6">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {rubricBuilderMetadata.note} Edit the rubric and save it to see it in use,
        or run a test on a sample. The revision section has its own example
        below.
      </p>

      <div className="grid gap-6 @5xl/page:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <RubricBuilder
          label="Rubric Builder demo"
          value={value}
          onValueChange={setValue}
          onTest={fakeRubricTest}
          testSamples={rubricTestSamples}
          onSubmit={(rubric) =>
            setSaved((previous) => ({ rubric, count: previous.count + 1 }))
          }
        />

        <section aria-labelledby="builder-demo-saved" className="min-w-0 space-y-3">
          <h3 id="builder-demo-saved" className="text-lg font-semibold">
            The saved rubric, in use
          </h3>
          {/* Always rendered, so screen readers announce the change. */}
          <p role="status" className="text-sm text-muted-foreground">
            {saved.count === 0
              ? "Nothing saved yet, so this is the rubric the builder started from."
              : `Saved ${saved.count === 1 ? "once" : `${saved.count} times`}. Your onSubmit handler received this rubric.`}
          </p>
          <SavedRubricInUse key={saved.count} rubric={saved.rubric} />
        </section>
      </div>
    </div>
  );
}
