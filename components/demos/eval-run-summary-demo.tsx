"use client";

import { useId, useState } from "react";

import { EvalRunSummary, type ErroredCasePolicy } from "@/registry/evalcn/ui/eval-run-summary";
import { evalBaselineFixture, evalRunFixture, evalRunMetadata } from "@/fixtures/eval-runs";

const CHOICES: ReadonlyArray<{ value: ErroredCasePolicy; label: string }> = [
  { value: "count-as-failed", label: "Errored cases count as failed" },
  { value: "exclude", label: "Errored cases are left out" },
];

export function EvalRunSummaryDemo() {
  const name = useId();
  const [policy, setPolicy] = useState<ErroredCasePolicy>("count-as-failed");

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {evalRunMetadata.note} Switch how errored cases are handled to see the pass rate and its formula change.
      </p>

      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold">Pass-rate formula</legend>
        <div className="flex flex-wrap gap-x-4">
          {CHOICES.map((choice) => (
            <label key={choice.value} className="flex min-h-11 items-center gap-2 text-sm @5xl/page:min-h-9">
              <input
                type="radio"
                name={name}
                value={choice.value}
                checked={policy === choice.value}
                onChange={() => setPolicy(choice.value)}
                className="size-4 accent-primary"
              />
              {choice.label}
            </label>
          ))}
        </div>
      </fieldset>

      <EvalRunSummary
        label="Synthetic support-ticket run, in the demo"
        run={evalRunFixture}
        baseline={evalBaselineFixture}
        erroredCases={policy}
      />
    </div>
  );
}
