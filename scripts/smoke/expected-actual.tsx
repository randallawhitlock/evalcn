"use client";

/**
 * Smoke-test usage of Expected / Actual, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import {
  ExpectedActual,
  type JsonValue,
} from "@/registry/evalcn/ui/expected-actual";

// Synthetic data written for this smoke test. Not a real evaluation.
const expected: JsonValue = {
  status: "ok",
  total: 12.5,
  items: [{ sku: "A-1" }, { sku: "B-7" }],
};

const actual: JsonValue = {
  status: "ok",
  total: 12.75,
  items: [{ sku: "A-1" }],
  note: null,
};

export default function ExpectedActualSmoke() {
  return (
    <section aria-label="Expected / Actual smoke test">
      <ExpectedActual
        label="Smoke comparison"
        expected={expected}
        actual={actual}
        tolerance={0.1}
        defaultShowMatches
      />
    </section>
  );
}
