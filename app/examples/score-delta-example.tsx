"use client";

import { useEffect, useState } from "react";

import { ScoreDelta } from "../../registry/evalcn/ui/score-delta";
import { scoreDeltaFixtures, scoreDeltaMetadata } from "../../fixtures/score-deltas";

export interface ScoreDeltaExampleProps {
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  layout: "inline" | "tile";
}

/** Renders every Score Delta fixture in the end-to-end test harness. */
export function ScoreDeltaExample({ width, layout }: ScoreDeltaExampleProps) {
  // Lets tests wait for hydration before they read the page.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        <h2 className="sr-only">Synthetic score deltas</h2>
        <ul className={layout === "tile" ? "grid gap-3" : "space-y-2"}>
          {scoreDeltaFixtures.map((fixture) => (
            <li key={fixture.id} data-testid={`fixture-${fixture.id}`}>
              <ScoreDelta {...fixture.props} layout={layout} />
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">{scoreDeltaMetadata.note}</p>
    </>
  );
}
