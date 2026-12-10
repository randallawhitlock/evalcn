"use client";

import { useState, type ReactNode } from "react";

import {
  PairwiseCompare,
  type Preference,
} from "@/registry/evalcn/ui/pairwise-compare";
import { criteriaPairFixtures } from "@/fixtures/criteria-pairs";
import { edgeCasePairs } from "@/fixtures/edge-cases";
import { pairwiseFixtures } from "@/fixtures/evaluations";
import { duplicateCriteria } from "@/fixtures/states";

const emptyPair = edgeCasePairs.find((pair) => pair.id === "edge-empty")!;
const ordinaryPair = pairwiseFixtures[0];
const criteriaPair = criteriaPairFixtures[0];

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

function rejectAfterDelay(): Promise<void> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error("Synthetic save failure")), 400);
  });
}

export function PairwiseEmptyResponseState() {
  const [value, setValue] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      mode="embedded"
      title="Empty response"
      prompt={emptyPair.prompt}
      responseA={emptyPair.responseA}
      responseB={emptyPair.responseB}
      value={value}
      onValueChange={setValue}
      rationale={rationale}
      onRationaleChange={setRationale}
    />
  );
}

export function PairwiseInvalidCriteriaState() {
  const [value, setValue] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      mode="embedded"
      title="Repeated criterion id"
      prompt={criteriaPair.testCase.prompt}
      responseA={criteriaPair.responseA}
      responseB={criteriaPair.responseB}
      value={value}
      onValueChange={setValue}
      rationale={rationale}
      onRationaleChange={setRationale}
      criteria={duplicateCriteria}
      criteriaValues={{}}
      onCriteriaValuesChange={() => undefined}
    />
  );
}

export function PairwiseRejectedSubmitState() {
  const [value, setValue] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <div className="space-y-3">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Submitting this one will fail on purpose. Pick a response and submit it.
      </p>
      <PairwiseCompare
        title="Rejected submit"
        prompt={ordinaryPair.testCase.prompt}
        responseA={ordinaryPair.responseA}
        responseB={ordinaryPair.responseB}
        value={value}
        onValueChange={setValue}
        rationale={rationale}
        onRationaleChange={setRationale}
        onSubmit={rejectAfterDelay}
      />
    </div>
  );
}

export function PairwiseNarrowState() {
  const [value, setValue] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <Narrow>
      <PairwiseCompare
        mode="embedded"
        title="Narrow container"
        prompt={ordinaryPair.testCase.prompt}
        responseA={ordinaryPair.responseA}
        responseB={ordinaryPair.responseB}
        value={value}
        onValueChange={setValue}
        rationale={rationale}
        onRationaleChange={setRationale}
        showDiff
      />
    </Narrow>
  );
}

export function PairwiseBlindState() {
  const [value, setValue] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      mode="embedded"
      title="Blind comparison"
      prompt={ordinaryPair.testCase.prompt}
      responseA={ordinaryPair.responseA}
      responseB={ordinaryPair.responseB}
      value={value}
      onValueChange={setValue}
      rationale={rationale}
      onRationaleChange={setRationale}
      blind
    />
  );
}
