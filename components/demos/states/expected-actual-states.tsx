"use client";

import type { ReactNode } from "react";

import { ExpectedActual, type JsonValue } from "@/registry/evalcn/ui/expected-actual";
import { expectedActualFixtures } from "@/fixtures/expected-actual";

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

function fixture(id: string) {
  const found = expectedActualFixtures.find((f) => f.id === id);
  if (!found) throw new Error(`No Expected / Actual fixture "${id}"`);
  return found;
}

export function ExpectedActualMatchesState() {
  const value = { status: "shipped", boxes: 3 };
  return (
    <ExpectedActual
      label="Synthetic order, every field matches"
      expected={value}
      actual={{ ...value }}
    />
  );
}

export function ExpectedActualMixedState() {
  const { expected, actual } = fixture("invoice");
  return (
    <ExpectedActual
      label="Synthetic invoice, mixed result"
      expected={expected}
      actual={actual}
    />
  );
}

export function ExpectedActualTypeMismatchState() {
  const { expected, actual } = fixture("tool-call");
  return (
    <ExpectedActual
      label="Synthetic tool call, a number against a string"
      expected={expected}
      actual={actual}
    />
  );
}

export function ExpectedActualSubtreeState() {
  // The whole customer is null, so it's one row, not a row for each field.
  return (
    <ExpectedActual
      label="Synthetic customer, a changed subtree"
      expected={{ customer: { name: "Example Co", tier: "standard" } }}
      actual={{ customer: null }}
    />
  );
}

export function ExpectedActualNullState() {
  const { expected, actual } = fixture("null-vs-missing");
  return (
    <ExpectedActual
      label="Synthetic person, null against missing"
      expected={expected}
      actual={actual}
    />
  );
}

export function ExpectedActualInvalidState() {
  // None of these is JSON, so none is compared. Each is rejected with a reason.
  const cycle: { [key: string]: JsonValue } = { name: "Example Co" };
  cycle.self = cycle;

  const getter: { [key: string]: JsonValue } = {};
  Object.defineProperty(getter, "total", { enumerable: true, get: () => 3 });

  return (
    <div className="space-y-4">
      <ExpectedActual
        label="Synthetic input, refers back to itself"
        expected={{ name: "Example Co" }}
        actual={cycle}
      />
      <ExpectedActual
        label="Synthetic input, not a number"
        expected={{ total: Number.NaN }}
        actual={{ total: Number.NaN }}
      />
      <ExpectedActual
        label="Synthetic input, has a getter"
        expected={{ total: 3 }}
        actual={getter}
      />
    </div>
  );
}

export function ExpectedActualTooLargeState() {
  // Fifteen values on each side is more than the limit of 20 allows together.
  const values = Array.from({ length: 15 }, (_, index) => index);
  return (
    <ExpectedActual
      label="Synthetic list, too large"
      expected={values}
      actual={values}
      limits={{ maxNodes: 20 }}
    />
  );
}

export function ExpectedActualCappedState() {
  // Eight rows differ, so the table shows 3 and says so. The long summary is
  // cut at 40 characters in each cell, and says how much was left out.
  const summary = "The synthetic reviewer reads the answer again and takes careful notes.";
  return (
    <ExpectedActual
      label="Synthetic report, capped"
      expected={{ summary, scores: [1, 2, 3, 4, 5, 6, 7] }}
      actual={{ summary: `${summary} Done.`, scores: [2, 3, 4, 5, 6, 7, 8] }}
      limits={{ maxRows: 3, maxValueLength: 40 }}
    />
  );
}

export function ExpectedActualNarrowState() {
  const { expected, actual } = fixture("invoice");
  return (
    <Narrow>
      <ExpectedActual
        label="Synthetic invoice, narrow"
        expected={expected}
        actual={actual}
      />
    </Narrow>
  );
}
