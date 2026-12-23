/**
 * Synthetic rubrics and responses for the Rubric Scorer demo, example page
 * and tests. Every rubric, response and score here is invented for
 * illustration. None of it is real model output or a real benchmark result.
 */

import type {
  Rubric,
  RubricScorerValue,
} from "../registry/evalcn/ui/rubric-scorer-scoring";

export interface RubricResponseFixture {
  id: string;
  label: string;
  prompt: string;
  content: string;
}

export interface RubricFixture {
  id: string;
  label: string;
  description: string;
  rubric: Rubric;
  response: RubricResponseFixture;
  /** A partly answered value, for read-only result and provisional demos. */
  partialValue: RubricScorerValue;
}

/**
 * A realistic mix: numeric (higher and lower is better, with anchors),
 * boolean and categorical criteria with explicit score mappings, one
 * optional criterion, one allowing N/A, and one with weight 0.
 */
export const supportReplyRubric: Rubric = {
  id: "synthetic-support-reply-v1",
  label: "Support reply quality (synthetic)",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Factual accuracy",
      description: "How well the reply matches the facts in the ticket.",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      weight: 3,
      anchors: [
        { value: 1, label: "Wrong", description: "Contradicts the ticket." },
        { value: 3, label: "Mixed", description: "Some claims are unsupported." },
        { value: 5, label: "Accurate", description: "Every claim is supported." },
      ],
    },
    {
      id: "length",
      kind: "numeric",
      label: "Excess words",
      description: "How many sentences could be cut without losing meaning.",
      min: 0,
      max: 4,
      direction: "lower-is-better",
      weight: 1,
      anchors: [
        { value: 0, label: "None", description: "Nothing to cut." },
        { value: 4, label: "Many", description: "Most of the reply is filler." },
      ],
    },
    {
      id: "greeting",
      kind: "boolean",
      label: "Greets the customer by name",
      labels: { true: "Yes, greets by name", false: "No greeting by name" },
      scores: { true: 1, false: 0 },
      weight: 1,
    },
    {
      id: "tone",
      kind: "categorical",
      label: "Tone",
      description: "The register the reply takes.",
      options: [
        { value: "cold", label: "Cold", description: "Curt or dismissive.", score: 0 },
        { value: "neutral", label: "Neutral", description: "Polite, plain.", score: 0.6 },
        { value: "warm", label: "Warm", description: "Friendly and specific.", score: 1 },
      ],
      weight: 2,
    },
    {
      id: "escalation",
      kind: "boolean",
      label: "Escalates when it should",
      description: "Not every ticket needs an escalation.",
      allowNotApplicable: true,
      scores: { true: 1, false: 0 },
    },
    {
      id: "style-notes",
      kind: "categorical",
      label: "Formatting notes",
      required: false,
      options: [
        { value: "plain", label: "Plain text", score: 1 },
        { value: "bulleted", label: "Bulleted", score: 0.5 },
      ],
    },
    {
      id: "reviewer-confidence",
      kind: "numeric",
      label: "Reviewer confidence (recorded, not scored)",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      weight: 0,
    },
  ],
};

/** Categorical options with no mapping: those criteria stay out of the aggregate. */
export const unmappedRubric: Rubric = {
  id: "synthetic-unmapped-v1",
  label: "Unmapped answers (synthetic)",
  criteria: [
    {
      id: "clarity",
      kind: "numeric",
      label: "Clarity",
      min: 0,
      max: 10,
      direction: "higher-is-better",
      step: 1,
    },
    {
      id: "topic",
      kind: "categorical",
      label: "Topic (label only, no score mapping)",
      options: [
        { value: "billing", label: "Billing" },
        { value: "shipping", label: "Shipping" },
        { value: "other", label: "Other" },
      ],
    },
    {
      id: "contains-pii",
      kind: "boolean",
      label: "Contains personal data (label only, no score mapping)",
    },
  ],
};

/** One numeric criterion with a long range and fine step, so it renders a number input. */
export const decimalRubric: Rubric = {
  id: "synthetic-decimal-v1",
  label: "Decimal score (synthetic)",
  criteria: [
    {
      id: "delta",
      kind: "numeric",
      label: "Score delta",
      min: -50,
      max: 50,
      direction: "higher-is-better",
      step: 0.01,
    },
  ],
};

/** Deliberately invalid: max is not above min, and an id repeats. */
export const invalidRubric: Rubric = {
  id: "synthetic-invalid-v1",
  label: "Invalid rubric (synthetic)",
  criteria: [
    {
      id: "tone",
      kind: "numeric",
      label: "Tone",
      min: 5,
      max: 1,
      direction: "higher-is-better",
    },
    {
      id: "tone",
      kind: "boolean",
      label: "Polite",
    },
  ],
};

const supportReplyResponse: RubricResponseFixture = {
  id: "synthetic-response-001",
  label: "Synthetic response",
  prompt: "My order 1042 arrived damaged. What can you do?",
  content:
    "Hi Sam, I am sorry your order arrived damaged. I have started a replacement for order 1042 and it ships tomorrow. You do not need to return the damaged item.",
};

const unmappedResponse: RubricResponseFixture = {
  id: "synthetic-response-002",
  label: "Synthetic response",
  prompt: "Where is my parcel?",
  content: "Your parcel left the depot this morning and should arrive by Friday.",
};

const decimalResponse: RubricResponseFixture = {
  id: "synthetic-response-003",
  label: "Synthetic response",
  prompt: "Rewrite the headline so it is shorter than the original.",
  content:
    "Original headline: 42 characters. Rewritten headline: 39 characters. Reviewers record the length change as a signed score, such as 1.05 or -0.5.",
};

export const rubricFixtures: readonly RubricFixture[] = [
  {
    id: "support-reply",
    label: "Support reply (all criterion kinds)",
    description:
      "Numeric, boolean and categorical criteria with anchors, an optional criterion, an N/A option and a weight 0 criterion.",
    rubric: supportReplyRubric,
    response: supportReplyResponse,
    partialValue: {
      accuracy: {
        answer: { status: "scored", value: 4 },
        rationale: "The replacement claim matches the ticket.",
      },
      length: { answer: { status: "scored", value: 1 }, rationale: "" },
      greeting: { answer: { status: "scored", value: true }, rationale: "" },
      escalation: { answer: { status: "not-applicable" }, rationale: "" },
    },
  },
  {
    id: "unmapped",
    label: "Unmapped answers",
    description:
      "A categorical and a boolean criterion with no score mapping: they are recorded but stay out of the aggregate.",
    rubric: unmappedRubric,
    response: unmappedResponse,
    partialValue: {
      clarity: { answer: { status: "scored", value: 8 }, rationale: "" },
      topic: { answer: { status: "scored", value: "shipping" }, rationale: "" },
    },
  },
  {
    id: "decimal",
    label: "Decimal score (number input)",
    description:
      "One numeric criterion with a long range and a fine step, so it takes typed numbers such as 1.05 or -0.5.",
    rubric: decimalRubric,
    response: decimalResponse,
    partialValue: {
      delta: { answer: { status: "scored", value: 1.05 }, rationale: "" },
    },
  },
];

/** An optional criterion that takes a typed number, for the end-to-end harness. */
export const optionalNumberRubric: Rubric = {
  id: "synthetic-optional-number-v1",
  label: "Optional number (synthetic)",
  criteria: [
    {
      id: "delta",
      kind: "numeric",
      label: "Score delta",
      min: -5000,
      max: 5000,
      direction: "higher-is-better",
      step: 0.01,
      required: false,
      allowNotApplicable: true,
    },
  ],
};

/** One word far wider than a 320px container. */
const longToken = "unbroken_label_".repeat(8);

const longLabelRubric: Rubric = {
  id: "synthetic-long-labels-v1",
  label: `Rubric${longToken}`,
  criteria: [
    {
      id: `topic`,
      kind: "categorical",
      label: `Topic${longToken}`,
      options: [
        { value: "a", label: `A${longToken}` },
        { value: "b", label: `B${longToken}` },
      ],
    },
    {
      id: longToken,
      kind: "numeric",
      label: `Length${longToken}`,
      min: 0,
      max: 1000,
      direction: "higher-is-better",
      required: false,
    },
  ],
};

/**
 * Cases only the end-to-end harness loads. Kept apart from rubricFixtures, so
 * the demo's list stays as it is.
 */
export const rubricHarnessFixtures: readonly RubricFixture[] = [
  {
    id: "optional-number",
    label: "Optional number",
    description: "One optional numeric criterion that takes typed numbers.",
    rubric: optionalNumberRubric,
    response: decimalResponse,
    partialValue: {},
  },
  {
    id: "long-labels",
    label: "Long unbroken labels",
    description:
      "Labels with no place to break, and an answer that isn't an option, so its issue message is long too.",
    rubric: longLabelRubric,
    response: { ...decimalResponse, label: `Response${longToken}` },
    partialValue: {
      topic: { answer: { status: "scored", value: longToken }, rationale: "" },
    },
  },
  {
    id: "long-invalid",
    label: "Long unbroken labels, invalid",
    description: "An invalid rubric whose reasons name a long id.",
    rubric: {
      ...longLabelRubric,
      criteria: longLabelRubric.criteria.map((criterion) => ({ ...criterion, weight: -1 })),
    },
    response: decimalResponse,
    partialValue: {},
  },
];
