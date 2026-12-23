"use client";

import { useEffect, useState } from "react";

import {
  EvalRunSummary,
  type ErroredCasePolicy,
  type EvalRun,
} from "../../registry/evalcn/ui/eval-run-summary";
import {
  evalBaselineFixture,
  evalRunFixture,
  evalRunMetadata,
  evalRunNoBaselineFixture,
} from "../../fixtures/eval-runs";

export interface EvalRunSummaryExampleProps {
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  baseline: boolean;
  errored: ErroredCasePolicy;
  /** Changes the baseline's dataset id, or removes it. */
  dataset: "same" | "different" | "unconfirmed";
}

function withDataset(baseline: EvalRun, dataset: EvalRunSummaryExampleProps["dataset"]): EvalRun {
  if (dataset === "same") return baseline;
  if (dataset === "different") return { ...baseline, datasetId: "synthetic-support-tickets-v3" };
  const { datasetId: _removed, ...rest } = baseline;
  void _removed;
  return rest;
}

/** Renders the Eval Run Summary in the end-to-end test harness. */
export function EvalRunSummaryExample({ width, baseline, errored, dataset }: EvalRunSummaryExampleProps) {
  // Lets tests wait for hydration before they read the page.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const run = baseline ? evalRunFixture : evalRunNoBaselineFixture;

  return (
    <>
      <button type="button" className="mb-3 min-h-11 rounded-md border border-input px-3">
        Before the summary
      </button>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        <EvalRunSummary
          label="Synthetic support-ticket run"
          run={run}
          baseline={baseline ? withDataset(evalBaselineFixture, dataset) : null}
          erroredCases={errored}
        />
      </div>
      <button type="button" className="mt-3 min-h-11 rounded-md border border-input px-3">
        After the summary
      </button>

      <p className="mt-4 text-xs text-muted-foreground">{evalRunMetadata.note}</p>
    </>
  );
}
