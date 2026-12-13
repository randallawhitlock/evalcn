"use client";

import { ScoreDelta } from "@/registry/evalcn/ui/score-delta";
import { scoreDeltaFixtures, scoreDeltaMetadata } from "@/fixtures/score-deltas";

const TILE_IDS = ["accuracy-up", "latency-down", "refusal-flat"] as const;

export function ScoreDeltaDemo() {
  const tiles = TILE_IDS.flatMap((id) => {
    const fixture = scoreDeltaFixtures.find((f) => f.id === id);
    return fixture ? [fixture] : [];
  });
  const sentence = scoreDeltaFixtures.find((f) => f.id === "length");

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {scoreDeltaMetadata.note} The run itself is made up too.
      </p>

      <div className="@container">
        <ul className="grid gap-3 @2xl:grid-cols-3">
          {tiles.map((fixture) => (
            <li key={fixture.id}>
              <ScoreDelta {...fixture.props} layout="tile" baselineLabel="last run" />
            </li>
          ))}
        </ul>
      </div>

      {sentence ? (
        <p className="max-w-[75ch] text-sm">
          <ScoreDelta {...sentence.props} layout="inline" baselineLabel="last run" />.
        </p>
      ) : null}
    </div>
  );
}
