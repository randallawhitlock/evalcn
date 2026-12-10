"use client";

import { useState, type ReactNode } from "react";

import {
  RubricScorer,
  RubricScorerResult,
  type RubricScorerValue,
} from "@/registry/evalcn/ui/rubric-scorer";
import {
  invalidRubric,
  rubricFixtures,
  supportReplyRubric,
} from "@/fixtures/rubrics";
import { completeSupportReplyValue } from "@/fixtures/states";

const fixture = rubricFixtures[0];
const response = {
  id: fixture.response.id,
  label: fixture.response.label,
  content: fixture.response.content,
};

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

export function RubricInvalidRubricState() {
  return (
    <RubricScorer
      mode="embedded"
      rubric={invalidRubric}
      value={{}}
      onValueChange={() => undefined}
    />
  );
}

export function RubricRejectedSubmitState() {
  // Starts fully answered so the submit button is ready.
  const [value, setValue] = useState<RubricScorerValue>(
    completeSupportReplyValue
  );

  return (
    <div className="space-y-3">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Submitting this one will fail on purpose. Every answer is filled in, so
        you can submit right away.
      </p>
      <RubricScorer
        rubric={supportReplyRubric}
        prompt={fixture.response.prompt}
        response={response}
        value={value}
        onValueChange={setValue}
        onSubmit={rejectAfterDelay}
      />
    </div>
  );
}

export function RubricProvisionalResultState() {
  return (
    <RubricScorerResult
      rubric={supportReplyRubric}
      value={fixture.partialValue}
      prompt={fixture.response.prompt}
      response={response}
    />
  );
}

export function RubricReadOnlyResultState() {
  return (
    <RubricScorerResult
      rubric={supportReplyRubric}
      value={completeSupportReplyValue}
      prompt={fixture.response.prompt}
      response={response}
    />
  );
}

export function RubricNarrowState() {
  const [value, setValue] = useState<RubricScorerValue>({});

  return (
    <Narrow>
      <RubricScorer
        mode="embedded"
        rubric={supportReplyRubric}
        prompt={fixture.response.prompt}
        response={response}
        value={value}
        onValueChange={setValue}
      />
    </Narrow>
  );
}
