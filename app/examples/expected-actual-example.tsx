"use client";

import { useEffect, useState } from "react";

import { ExpectedActual } from "../../registry/evalcn/ui/expected-actual";
import type { ExpectedActualFixture } from "../../fixtures/types";
import { expectedActualMetadata } from "../../fixtures/expected-actual";

export interface ExpectedActualExampleProps {
  fixture: ExpectedActualFixture;
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Start with the matching fields shown. */
  showMatches: boolean;
}

/** Host for Expected / Actual in the end-to-end test harness. */
export function ExpectedActualExample({
  fixture,
  width,
  showMatches,
}: ExpectedActualExampleProps) {
  // Lets tests wait for hydration before they interact with the controls.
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
        <ExpectedActual
          label={fixture.label}
          expected={fixture.expected}
          actual={fixture.actual}
          tolerance={fixture.tolerance}
          defaultShowMatches={showMatches}
        />
      </div>

      <p className="mt-4 text-xs text-muted-foreground">{expectedActualMetadata.note}</p>
    </>
  );
}
