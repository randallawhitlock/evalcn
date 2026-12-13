"use client";

import type { ReactNode } from "react";

import { ScoreDelta, type ScoreDeltaProps } from "@/registry/evalcn/ui/score-delta";
import { scoreDeltaFixtures } from "@/fixtures/score-deltas";

function Narrow({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="narrow-container"
      style={{ width: "320px", maxWidth: "100%" }}
    >
      {children}
    </div>
  );
}

function fixtureProps(id: string): ScoreDeltaProps {
  const fixture = scoreDeltaFixtures.find((f) => f.id === id);
  if (!fixture) throw new Error(`No Score Delta fixture "${id}"`);
  return fixture.props;
}

export function ScoreDeltaNoValueState() {
  return <ScoreDelta {...fixtureProps("no-value")} layout="tile" />;
}

export function ScoreDeltaNoBaselineState() {
  return <ScoreDelta {...fixtureProps("no-baseline")} layout="tile" />;
}

export function ScoreDeltaUnchangedState() {
  return <ScoreDelta {...fixtureProps("refusal-flat")} layout="tile" />;
}

export function ScoreDeltaLowerIsBetterState() {
  return <ScoreDelta {...fixtureProps("latency-down")} layout="tile" />;
}

export function ScoreDeltaNeutralState() {
  return (
    <ScoreDelta
      label="Answer length, shorter"
      kind="number"
      value={250}
      baseline={280}
      direction="neutral"
      format={(value) => `${value} tokens`}
      layout="tile"
    />
  );
}

export function ScoreDeltaZeroBaselineState() {
  return <ScoreDelta {...fixtureProps("requests-from-zero")} layout="tile" />;
}

export function ScoreDeltaInvalidState() {
  // A share has to sit between 0 and 1. 82 looks like a percent, so it is
  // rejected and never scaled for you.
  return (
    <ScoreDelta
      label="Accuracy"
      kind="share"
      value={82}
      baseline={0.78}
      direction="higher-is-better"
      layout="tile"
    />
  );
}

export function ScoreDeltaNarrowState() {
  return (
    <Narrow>
      <ScoreDelta
        {...fixtureProps("accuracy-up")}
        label="Accuracy, narrow"
        layout="tile"
      />
    </Narrow>
  );
}
