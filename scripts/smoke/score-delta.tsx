"use client";

/**
 * Smoke-test usage of Score Delta, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { ScoreDelta } from "@/registry/evalcn/ui/score-delta";

// Synthetic data written for this smoke test. Not a real evaluation.
export default function ScoreDeltaSmoke() {
  return (
    <section aria-label="Score Delta smoke">
      <p>
        <ScoreDelta
          label="Accuracy"
          kind="share"
          value={0.82}
          baseline={0.78}
          direction="higher-is-better"
        />
      </p>
      <ScoreDelta
        layout="tile"
        label="Latency"
        kind="number"
        value={640}
        baseline={720}
        direction="lower-is-better"
        format={(value) => `${value} ms`}
      />
    </section>
  );
}
