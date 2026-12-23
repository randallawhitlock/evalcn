import type { ConfidenceLevel } from "../registry/evalcn/ui/confidence-rating-state";
import type { Rubric } from "../registry/evalcn/ui/rubric-scorer-scoring";
import type { ConfidenceQueueItem } from "./types";

/**
 * Synthetic items for the Confidence Rating demo and end-to-end harness.
 * Every prompt, response, rubric and level description below was written for
 * this file and is invented. None of it is real model output, and none of it
 * represents a benchmark result.
 */

export const confidenceMetadata = {
  source: "synthetic",
  note: "Synthetic items for Confidence Rating. Not real model output or benchmark results.",
} as const;

const requiredRubric = (id: string): Rubric => ({
  id,
  label: "Answer check (synthetic)",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Accuracy",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      anchors: [
        { value: 1, label: "Wrong" },
        { value: 5, label: "Right" },
      ],
    },
    {
      id: "complete",
      kind: "boolean",
      label: "Answers the whole question",
      scores: { true: 1, false: 0 },
    },
  ],
});

export const confidenceQueueItems: readonly ConfidenceQueueItem[] = [
  {
    id: "conf-1",
    title: "Boiling point",
    prompt: "At what temperature does water boil at sea level, in Celsius?",
    response: {
      id: "conf-1-r",
      content: "Water boils at 100 degrees Celsius at sea level.",
    },
    rubric: requiredRubric("synthetic-answer-check-v1"),
    ratingRequired: true,
  },
  {
    id: "conf-2",
    title: "Capital city",
    prompt: "Name the capital of a made-up country called Westmark.",
    response: {
      id: "conf-2-r",
      content: "Westmark has no capital, because it is a fictional country.",
    },
    rubric: requiredRubric("synthetic-answer-check-v1"),
    ratingRequired: true,
  },
  {
    id: "conf-3",
    title: "Optional notes",
    prompt: "Name one even number.",
    response: { id: "conf-3-r", content: "Four is an even number." },
    rubric: {
      id: "synthetic-optional-notes-v1",
      label: "Optional notes (synthetic)",
      criteria: [
        {
          id: "needs-follow-up",
          kind: "boolean",
          label: "Needs follow-up",
          scores: { true: 0, false: 1 },
          required: false,
        },
        {
          id: "tone",
          kind: "numeric",
          label: "Tone",
          min: 1,
          max: 3,
          direction: "higher-is-better",
          required: false,
        },
      ],
    },
    ratingRequired: false,
  },
];

/**
 * A five-level scale whose levels carry descriptions, so the harness can
 * check the muted description text inside a chosen level. The installed
 * default scale has no descriptions.
 */
export const describedConfidenceScale: readonly ConfidenceLevel[] = [
  { value: "not", label: "Not confident", description: "I am guessing." },
  { value: "slight", label: "Slightly confident", description: "I lean one way, with doubts." },
  { value: "fair", label: "Fairly confident", description: "I checked the main points." },
  { value: "very", label: "Very confident", description: "I checked and found no gaps." },
  { value: "certain", label: "Certain", description: "I would stake the review on it." },
];

/** Labels with no place to break, for the end-to-end harness. */
export const longLabelConfidenceScale: readonly ConfidenceLevel[] = [
  { value: "low", label: "Low_confidence_level_".repeat(4), description: "description_".repeat(8) },
  { value: "high", label: "High_confidence_level_".repeat(4) },
];
