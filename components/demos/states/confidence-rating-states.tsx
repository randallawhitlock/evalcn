"use client";

import { useState, type ReactNode } from "react";

import {
  ConfidenceRating,
  EMPTY_CONFIDENCE_VALUE,
  THREE_LEVEL_CONFIDENCE_SCALE,
  type ConfidenceLevel,
  type ConfidenceRatingValue,
} from "@/registry/evalcn/ui/confidence-rating";
import { describedConfidenceScale } from "@/fixtures/confidence";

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

export function ConfidenceUnratedState() {
  // Nothing is chosen, and the person has already tried to move on.
  return (
    <ConfidenceRating
      mode="embedded"
      label="Confidence, nothing picked yet"
      value={EMPTY_CONFIDENCE_VALUE}
      onValueChange={() => undefined}
      showValidation
    />
  );
}

export function ConfidenceReasonRequiredState() {
  const [value, setValue] = useState<ConfidenceRatingValue>({
    level: "slight",
    reason: "",
  });
  return (
    <ConfidenceRating
      mode="embedded"
      label="Confidence, reason needed"
      value={value}
      onValueChange={setValue}
      reason={{ requiredAtOrBelow: "fair" }}
      showValidation
    />
  );
}

export function ConfidenceOptionalClearedState() {
  // Optional, and already cleared. Clearing a level keeps what was typed as the reason.
  const [value, setValue] = useState<ConfidenceRatingValue>({
    level: null,
    reason: "Checked the main points.",
  });
  return (
    <ConfidenceRating
      mode="embedded"
      label="Confidence, optional"
      value={value}
      onValueChange={setValue}
      required={false}
    />
  );
}

export function ConfidenceClearedRequiredReasonState() {
  // Optional and cleared. The reason rule only applies once a level is chosen.
  const [value, setValue] = useState<ConfidenceRatingValue>(EMPTY_CONFIDENCE_VALUE);
  return (
    <ConfidenceRating
      mode="embedded"
      label="Confidence, cleared"
      value={value}
      onValueChange={setValue}
      required={false}
      reason="required"
      showValidation
    />
  );
}

const oneLevelScale: readonly ConfidenceLevel[] = [
  { value: "only", label: "Only level" },
];

export function ConfidenceInvalidScaleState() {
  // A scale needs at least two levels. It's rejected, not padded.
  return (
    <ConfidenceRating
      mode="embedded"
      label="Confidence, invalid scale"
      scale={oneLevelScale}
      value={EMPTY_CONFIDENCE_VALUE}
      onValueChange={() => undefined}
    />
  );
}

export function ConfidenceThreeLevelState() {
  const [value, setValue] = useState<ConfidenceRatingValue>({
    level: "medium",
    reason: "",
  });
  return (
    <ConfidenceRating
      mode="embedded"
      label="Confidence, three levels"
      scale={THREE_LEVEL_CONFIDENCE_SCALE}
      scaleId="evalcn-confidence-3"
      value={value}
      onValueChange={setValue}
    />
  );
}

export function ConfidenceNarrowState() {
  const [value, setValue] = useState<ConfidenceRatingValue>({
    level: "very",
    reason: "",
  });
  return (
    <Narrow>
      <ConfidenceRating
        mode="embedded"
        label="Confidence, narrow"
        scale={describedConfidenceScale}
        value={value}
        onValueChange={setValue}
      />
    </Narrow>
  );
}
