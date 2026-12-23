import type { RubricTestResult, RubricTestSample } from "../registry/evalcn/ui/rubric-builder";
import type { Rubric } from "../registry/evalcn/ui/rubric-scorer-scoring";

/**
 * Synthetic rubric and test samples for the Rubric Builder demo and
 * end-to-end harness. The rubric, the samples and every answer the fake test
 * gives were invented for this file. None of it is a real model's output or a
 * benchmark result.
 */

export const rubricBuilderMetadata = {
  source: "synthetic",
  note: "The rubric, the sample replies and the test answers are invented for the demo. They are not benchmark results and say nothing about any real model.",
} as const;

/**
 * A rubric that already exists, so its ids and option values arrive locked.
 * One criterion of each kind: a 1 to 5 scale with two anchors, a Yes / No
 * with scores, and a Choice with a score on each of its three options.
 */
export const existingRubricFixture: Rubric = {
  id: "synthetic-support-reply-v1",
  label: "Support reply quality (synthetic)",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Accuracy",
      description: "How well the reply matches the facts in the ticket.",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      weight: 3,
      anchors: [
        { value: 1, label: "Wrong", description: "Contradicts the ticket." },
        { value: 5, label: "Accurate", description: "Every claim is supported." },
      ],
    },
    {
      id: "greeting",
      kind: "boolean",
      label: "Greets the customer by name",
      labels: { true: "Yes, by name", false: "No name" },
      scores: { true: 1, false: 0 },
      weight: 1,
    },
    {
      id: "tone",
      kind: "categorical",
      label: "Tone",
      description: "The register the reply takes.",
      weight: 2,
      allowNotApplicable: true,
      options: [
        { value: "warm", label: "Warm", description: "Friendly and personal.", score: 1 },
        { value: "neutral", label: "Neutral", description: "Plain and polite.", score: 0.6 },
        { value: "curt", label: "Curt", description: "Short to the point of rude.", score: 0 },
      ],
    },
  ],
};

export const rubricTestSamples: readonly RubricTestSample[] = [
  {
    id: "refund-reply",
    label: "Refund reply",
    content:
      "Hi Dana, thanks for waiting. Your refund of $24.00 went out today and should reach you in three to five business days.",
  },
  {
    id: "terse-reply",
    label: "Terse reply",
    content: "Refund sent.",
  },
  {
    id: "fails",
    label: "A sample the test can't judge",
    content: "This sample makes the fake test reject, so the failure state can be seen.",
  },
];

/** How far up its scale the fake test answers a sample, from 0 to 1. */
const levels: Readonly<Record<string, number>> = {
  "refund-reply": 0.75,
  "terse-reply": 0.25,
};

/** The answers the fake judge gives a sample, the same every time. A pure function of its two arguments. */
export function rubricTestAnswers(rubric: Rubric, sample: RubricTestSample): RubricTestResult {
  const level = Object.prototype.hasOwnProperty.call(levels, sample.id) ? levels[sample.id] : 0.5;
  return {
    criteria: rubric.criteria.map((criterion) => {
      const rationale = `Synthetic answer for ${sample.label}.`;
      if (criterion.kind === "numeric") {
        const value = Math.min(
          criterion.max,
          Math.max(criterion.min, Math.round(criterion.min + (criterion.max - criterion.min) * level)),
        );
        return { criterionId: criterion.id, answer: { status: "scored", value }, rationale };
      }
      if (criterion.kind === "boolean") {
        return { criterionId: criterion.id, answer: { status: "scored", value: level >= 0.5 }, rationale };
      }
      const index = Math.min(
        criterion.options.length - 1,
        Math.round((1 - level) * (criterion.options.length - 1)),
      );
      return {
        criterionId: criterion.id,
        answer: { status: "scored", value: criterion.options[index].value },
        rationale,
      };
    }),
  };
}

/**
 * A stand-in for your own judge. After 300 ms it answers every criterion of
 * the rubric it is given, the same way every time, and it rejects for the
 * sample with the id "fails".
 */
export function fakeRubricTest(
  rubric: Rubric,
  sample: RubricTestSample,
): Promise<RubricTestResult> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (sample.id === "fails") {
        reject(new Error("The synthetic judge is offline."));
        return;
      }
      resolve(rubricTestAnswers(rubric, sample));
    }, 300);
  });
}
