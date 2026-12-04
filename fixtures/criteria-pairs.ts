import type {
  CompareResponse,
  PairwiseCriterion,
} from "../registry/evalcn/ui/pairwise-compare";

import type { EvalCase } from "./types";

/**
 * Synthetic pairs, each with its own questions, for the example that lists
 * several comparisons on one page.
 *
 * Every response below was written for this file. None of it is real model
 * output, and none of it represents a benchmark result.
 */

export interface CriteriaPairFixture {
  id: string;
  testCase: EvalCase;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria: readonly PairwiseCriterion[];
}

export const criteriaPairMetadata = {
  name: "evalcn criteria pairs",
  schemaVersion: "1.0.0",
  datasetVersion: "0.1.0",
  source: "synthetic",
  description:
    "Synthetic pairs with per-pair questions. Not real model output or benchmark results.",
} as const;

const accuracy: PairwiseCriterion = {
  id: "accuracy",
  label: "Accuracy",
  description: "Which response is more factually correct?",
};

const helpfulness: PairwiseCriterion = {
  id: "helpfulness",
  label: "Helpfulness",
  description: "Which response does more to help with what was asked?",
};

const tone: PairwiseCriterion = {
  id: "tone",
  label: "Tone",
  description: "Which response suits the situation better in tone?",
  required: false,
};

const instructions: PairwiseCriterion = {
  id: "instructions",
  label: "Instruction following",
  description: "Which response keeps to the format the prompt asked for?",
};

export const criteriaPairFixtures = [
  {
    id: "criteria-001",
    testCase: {
      id: "support-001",
      category: "Customer support",
      prompt:
        "A customer writes: \"I was charged twice for one order. What should I do?\" Reply as the support agent.",
    },
    responseA: {
      id: "criteria-001-a",
      label: "Synthetic model A",
      content:
        "Sorry about the double charge. The second one is usually a " +
        "temporary card authorization that disappears within 3 to 5 " +
        "business days. If both are still there after that, reply with " +
        "your order number and we will refund the extra charge.",
    },
    responseB: {
      id: "criteria-001-b",
      label: "Synthetic model B",
      content:
        "You were charged twice because you pressed the button twice. " +
        "Contact your bank.",
    },
    criteria: [accuracy, helpfulness, tone],
  },
  {
    id: "criteria-002",
    testCase: {
      id: "summary-001",
      category: "Summarization",
      prompt:
        "Summarize in one sentence: \"The council voted 7 to 2 on Tuesday to extend weekend library hours from March. The cost comes from an existing reserve, so no new taxes are needed.\"",
    },
    responseA: {
      id: "criteria-002-a",
      label: "Synthetic model A",
      content:
        "The council voted 7 to 2 to extend weekend library hours from " +
        "March, paid for from an existing reserve rather than new taxes.",
    },
    responseB: {
      id: "criteria-002-b",
      label: "Synthetic model B",
      content:
        "The council unanimously approved new taxes for longer library " +
        "hours. The change starts in March. It applies on weekends.",
    },
    criteria: [accuracy, instructions],
  },
  {
    id: "criteria-003",
    testCase: {
      id: "code-001",
      category: "Programming",
      prompt:
        "Write a JavaScript function that returns the largest number in an array of numbers.",
    },
    responseA: {
      id: "criteria-003-a",
      label: "Synthetic model A",
      content:
        "function largest(numbers) {\n" +
        "  return Math.max(...numbers);\n" +
        "}\n\n" +
        "An empty array returns -Infinity.",
    },
    responseB: {
      id: "criteria-003-b",
      label: "Synthetic model B",
      content:
        "function largest(numbers) {\n" +
        "  let max = 0;\n" +
        "  for (const n of numbers) if (n > max) max = n;\n" +
        "  return max;\n" +
        "}",
    },
    criteria: [accuracy, helpfulness],
  },
] as const satisfies readonly CriteriaPairFixture[];
