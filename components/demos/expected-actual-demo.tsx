"use client";

import { useId, useState } from "react";

import { ExpectedActual } from "@/registry/evalcn/ui/expected-actual";
import {
  expectedActualFixtures,
  expectedActualMetadata,
} from "@/fixtures/expected-actual";

/** The cases that make a sensible demo. The limit fixtures live in the states. */
const DEMO_IDS = ["invoice", "tool-call", "label", "null-vs-missing"] as const;

export function ExpectedActualDemo() {
  const name = useId();
  const [selectedId, setSelectedId] = useState<string>(DEMO_IDS[0]);
  const choices = DEMO_IDS.flatMap((id) => {
    const fixture = expectedActualFixtures.find((f) => f.id === id);
    return fixture ? [fixture] : [];
  });
  const fixture = choices.find((f) => f.id === selectedId) ?? choices[0];

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {expectedActualMetadata.note} Pick a case to see how it reads.
      </p>

      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold">Example</legend>
        <div className="flex flex-wrap gap-x-4">
          {choices.map((choice) => (
            <label
              key={choice.id}
              className="flex min-h-11 items-center gap-2 text-sm @5xl/page:min-h-9"
            >
              <input
                type="radio"
                name={name}
                value={choice.id}
                checked={choice.id === fixture.id}
                onChange={() => setSelectedId(choice.id)}
                className="size-4 accent-primary"
              />
              {choice.label}
            </label>
          ))}
        </div>
      </fieldset>

      {/* Keyed by case, so the show-matches toggle starts fresh for each one. */}
      <ExpectedActual
        key={fixture.id}
        label={`${fixture.label}, in the demo`}
        expected={fixture.expected}
        actual={fixture.actual}
        tolerance={fixture.tolerance}
      />
    </div>
  );
}
