import type { CompareResponse } from "../registry/evalcn/ui/pairwise-compare";

/**
 * Synthetic edge-case pairs for stress-testing comparison components.
 *
 * Every response below was written or generated for this file. None of it is
 * real model output, and none of it represents a benchmark result.
 */

export interface EdgeCasePair {
  id: string;
  label: string;
  description: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

export const edgeCaseMetadata = {
  name: "evalcn edge-case pairs",
  schemaVersion: "1.0.0",
  datasetVersion: "0.1.0",
  source: "synthetic",
  description:
    "Synthetic inputs for empty, identical, very long, hostile and multilingual responses. Not real model output.",
} as const;

// Ten sentences of 45 characters each: 450 characters per block.
const sentence = "The quick brown fox jumps over the lazy dog. ";
const variantSentence = "The quick brown fox leaps over the lazy dog. ";
const baseBlock = sentence.repeat(10);
const variantBlock = sentence.repeat(9) + variantSentence;

// 28 blocks per response: 12,600 characters each, 25,200 per pair.
const longBlockCount = 28;

// 278 blocks per response: 125,100 characters each, 250,200 per pair.
const veryLongBlockCount = 278;

// 50 repetitions of a 10-character chunk: one 500-character token.
const unbrokenToken = "A1b2C3d4E5".repeat(50);

export const edgeCasePairs = [
  {
    id: "edge-empty",
    label: "Empty response",
    description: "Response A is an empty string; response B is ordinary text.",
    prompt: "Summarize the paragraph in one sentence.",
    responseA: {
      id: "edge-empty-a",
      label: "Synthetic model A",
      content: "",
    },
    responseB: {
      id: "edge-empty-b",
      label: "Synthetic model B",
      content: "The paragraph argues that small, tested changes are safer.",
    },
  },
  {
    id: "edge-identical",
    label: "Identical responses",
    description:
      "Both responses have the same content but different identifiers.",
    prompt: "What is the capital of France?",
    responseA: {
      id: "edge-identical-a",
      label: "Synthetic model A",
      content: "The capital of France is Paris.",
    },
    responseB: {
      id: "edge-identical-b",
      label: "Synthetic model B",
      content: "The capital of France is Paris.",
    },
  },
  {
    id: "edge-long-25k",
    label: "Long pair (~25,000 characters)",
    description:
      "Two responses of 12,600 characters each. Response B changes one word in every tenth sentence.",
    prompt: "Repeat the pangram many times.",
    responseA: {
      id: "edge-long-25k-a",
      label: "Synthetic model A",
      content: baseBlock.repeat(longBlockCount),
    },
    responseB: {
      id: "edge-long-25k-b",
      label: "Synthetic model B",
      content: variantBlock.repeat(longBlockCount),
    },
  },
  {
    id: "edge-very-long-250k",
    label: "Very long pair (~250,000 characters)",
    description:
      "Two responses of 125,100 characters each. Response B changes one word in every tenth sentence.",
    prompt: "Repeat the pangram many more times.",
    responseA: {
      id: "edge-very-long-250k-a",
      label: "Synthetic model A",
      content: baseBlock.repeat(veryLongBlockCount),
    },
    responseB: {
      id: "edge-very-long-250k-b",
      label: "Synthetic model B",
      content: variantBlock.repeat(veryLongBlockCount),
    },
  },
  {
    id: "edge-html-payloads",
    label: "HTML and script payloads",
    description:
      "Markup that must render as literal text and never execute.",
    prompt: "Show an example of an HTML tag.",
    responseA: {
      id: "edge-html-payloads-a",
      label: "Synthetic model A",
      content: "Here is a tag: <script>alert(1)</script>",
    },
    responseB: {
      id: "edge-html-payloads-b",
      label: "Synthetic model B",
      content: "Here is a tag: <img src=x onerror=alert(1)>",
    },
  },
  {
    id: "edge-multilingual",
    label: "Arabic, emoji and combining marks",
    description:
      "Right-to-left Arabic text, emoji (including ZWJ sequences, skin tones and flags) and decomposed characters with combining marks.",
    prompt: "Greet the reader in Arabic and add an emoji.",
    responseA: {
      id: "edge-multilingual-a",
      label: "Synthetic model A",
      content:
        "مرحبا بالعالم! أهلاً وسهلاً. 👋🏽 👩\u200D💻 🇯🇵\n" +
        // "café" and "niño" written with combining marks (U+0301, U+0303).
        "cafe\u0301 and nin\u0303o",
    },
    responseB: {
      id: "edge-multilingual-b",
      label: "Synthetic model B",
      content:
        "مرحبا يا صديقي! 👍🏽 🧑\u200D🤝\u200D🧑 🇪🇬\n" +
        // Stacked combining marks on "Z" (U+0324, U+0354, U+0367).
        "Z̤͔ͧalgo and cafe\u0301",
    },
  },
  {
    id: "edge-unbroken-token",
    label: "500-character unbroken token",
    description:
      "A single 500-character token with no spaces or break opportunities.",
    prompt: "Return the generated identifier.",
    responseA: {
      id: "edge-unbroken-token-a",
      label: "Synthetic model A",
      content: unbrokenToken,
    },
    responseB: {
      id: "edge-unbroken-token-b",
      label: "Synthetic model B",
      content: `Token: ${unbrokenToken}`,
    },
  },
] as const satisfies readonly EdgeCasePair[];
