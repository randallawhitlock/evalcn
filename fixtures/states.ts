/**
 * Synthetic data for the "States" examples on the component docs pages.
 * Everything here is invented. None of it is real model output or a
 * benchmark result.
 */

import type { PairwiseCriterion } from "../registry/evalcn/ui/pairwise-compare";
import type { RubricScorerValue } from "../registry/evalcn/ui/rubric-scorer-scoring";

/** Two questions that share one id, which the component rejects. */
export const duplicateCriteria: readonly PairwiseCriterion[] = [
  {
    id: "accuracy",
    label: "Accuracy",
    description: "Which response is more factually correct?",
  },
  {
    id: "accuracy",
    label: "Helpfulness",
    description: "Which response does more to help?",
  },
];

/**
 * Every criterion of `supportReplyRubric` answered, except the optional
 * "Formatting notes". The read-only result built from it is not provisional.
 */
export const completeSupportReplyValue: RubricScorerValue = {
  accuracy: {
    answer: { status: "scored", value: 4 },
    rationale: "The replacement claim matches the ticket.",
  },
  length: { answer: { status: "scored", value: 1 }, rationale: "" },
  greeting: { answer: { status: "scored", value: true }, rationale: "" },
  tone: { answer: { status: "scored", value: "warm" }, rationale: "" },
  escalation: { answer: { status: "not-applicable" }, rationale: "" },
  "reviewer-confidence": {
    answer: { status: "scored", value: 4 },
    rationale: "",
  },
};
