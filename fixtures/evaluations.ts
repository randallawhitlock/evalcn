import type {
  CompareResponse,
  Preference,
} from "../registry/evalcn/ui/pairwise-compare";

import type { EvalCase } from "./types";

export interface PairwiseFixture {
  id: string;
  testCase: EvalCase;
  responseA: CompareResponse;
  responseB: CompareResponse;
  expectedPreference?: Preference;
}

export const fixtureMetadata = {
  name: "evalcn demonstration dataset",
  schemaVersion: "1.0.0",
  datasetVersion: "0.1.0",
  source: "synthetic",
  description:
    "Illustrative evaluation examples. Not real model benchmark results.",
} as const;

export const pairwiseFixtures = [
  {
    id: "pairwise-001",
    testCase: {
      id: "js-001",
      category: "JavaScript",
      prompt: "Explain how closures work in JavaScript.",
      tags: ["programming", "fundamentals"],
    },
    responseA: {
      id: "response-001",
      label: "Synthetic model A",
      content:
        "A closure is a function that retains access to variables " +
        "from its enclosing lexical scope, even after the enclosing " +
        "function has returned.",
    },
    responseB: {
      id: "response-002",
      label: "Synthetic model B",
      content:
        "A closure is a function that retains access to global " +
        "variables after the function has returned.",
    },
    expectedPreference: "a",
  },
  {
    id: "pairwise-002",
    testCase: {
      id: "science-001",
      category: "Factual accuracy",
      prompt:
        "Why does the Moon appear to change shape throughout the month?",
    },
    responseA: {
      id: "response-003",
      label: "Synthetic model A",
      content:
        "The Moon changes shape because Earth's shadow covers " +
        "different portions of its surface throughout the month.",
    },
    responseB: {
      id: "response-004",
      label: "Synthetic model B",
      content:
        "The Moon's phases occur because we see different portions " +
        "of its sunlit surface as it orbits Earth.",
    },
    expectedPreference: "b",
  },
  {
    id: "pairwise-003",
    testCase: {
      id: "instruction-001",
      category: "Instruction following",
      prompt:
        "Name three programming languages. Return only a comma-separated list.",
    },
    responseA: {
      id: "response-005",
      label: "Synthetic model A",
      content: "JavaScript, Python, Rust",
    },
    responseB: {
      id: "response-006",
      label: "Synthetic model B",
      content:
        "Here are three popular programming languages:\n\n" +
        "1. JavaScript\n2. Python\n3. Rust",
    },
    expectedPreference: "a",
  },
  {
    id: "pairwise-004",
    testCase: {
      id: "math-001",
      category: "Reasoning",
      prompt:
        "What is the time complexity of binary search on a sorted array?",
    },
    responseA: {
      id: "response-007",
      label: "Synthetic model A",
      content:
        "Binary search has a worst-case time complexity of O(log n).",
    },
    responseB: {
      id: "response-008",
      label: "Synthetic model B",
      content:
        "The worst-case time complexity of binary search is O(log n).",
    },
    expectedPreference: "tie",
  },
  {
    id: "pairwise-005",
    testCase: {
      id: "math-002",
      category: "Mathematics",
      prompt: "What is 12 multiplied by 12?",
    },
    responseA: {
      id: "response-009",
      label: "Synthetic model A",
      content: "12 multiplied by 12 equals 124.",
    },
    responseB: {
      id: "response-010",
      label: "Synthetic model B",
      content: "12 multiplied by 12 equals 132.",
    },
    expectedPreference: "neither",
  },
] as const satisfies readonly PairwiseFixture[];
