"use client";

/**
 * Smoke-test usage of Rubric Builder, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  RubricBuilder,
  emptyRubricBuilderValue,
  type RubricBuilderValue,
} from "@/registry/evalcn/ui/rubric-builder";
// The block installs Rubric Scorer's files too, so the Rubric type is there.
import type { Rubric } from "@/registry/evalcn/ui/rubric-scorer";

export default function RubricBuilderSmoke() {
  const [value, setValue] = useState<RubricBuilderValue>(emptyRubricBuilderValue);
  const [saved, setSaved] = useState<Rubric | null>(null);

  return (
    <section aria-label="Rubric Builder smoke test">
      <RubricBuilder
        value={value}
        onValueChange={setValue}
        onSubmit={(rubric) => setSaved(rubric)}
      />

      <pre>{JSON.stringify(saved, null, 2)}</pre>
    </section>
  );
}
