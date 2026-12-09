import type { ReviewStatuses } from "../registry/evalcn/ui/review-queue";

import type { ReviewFixtureItem } from "./types";

/**
 * Synthetic pairs for the Review Queue demo and end-to-end harness.
 *
 * Every prompt and response below was written for this file. None of it is
 * real model output, and none of it represents a benchmark result.
 */

export const reviewQueueMetadata = {
  name: "evalcn review queue items",
  schemaVersion: "1.0.0",
  datasetVersion: "0.1.0",
  source: "synthetic",
  description:
    "Synthetic pairs for the Review Queue. Not real model output or benchmark results.",
} as const;

// Five sentences, repeated into a long response that wraps and scrolls.
const longParagraph =
  "A review queue works best when each item stands alone, so that a reviewer can judge it without remembering the last one. " +
  "Keep the instructions short, show the prompt next to both responses, and ask for a rationale only when a decision needs defending. " +
  "Save after every item, so that closing the tab loses at most one judgment. " +
  "Let the reviewer skip an item they cannot judge and come back to it later. " +
  "Mark an item for a second opinion without treating it as finished or unfinished. ";

const longResponse = Array.from({ length: 6 }, () => longParagraph)
  .join("\n\n")
  .trim();

export const reviewQueueFixtures: readonly ReviewFixtureItem[] = [
  {
    id: "item-1",
    title: "Reschedule an appointment",
    source: "synthetic",
    prompt: "Write a two-sentence note asking to move Thursday's dentist appointment to next week.",
    responseA: {
      id: "item-1-a",
      content:
        "Hello, I need to move my Thursday appointment to some time next week. Could you let me know which days have an opening?",
    },
    responseB: {
      id: "item-1-b",
      content:
        "Dear office team, I regret that I cannot attend on Thursday. Please reschedule me for any weekday next week, and thank you for your flexibility.",
    },
  },
  {
    id: "item-2",
    title: "Explain a unit conversion",
    source: "synthetic",
    prompt: "How many millilitres are in a US cup?",
    responseA: {
      id: "item-2-a",
      content: "A US cup is about 237 millilitres. Recipes often round it to 240.",
    },
    responseB: {
      id: "item-2-b",
      content: "A US cup is 250 millilitres exactly, the same as a metric cup.",
    },
  },
  {
    id: "item-3",
    title: "Summarize a short paragraph",
    source: "synthetic",
    prompt:
      "Summarize in one sentence: The library will close early on Friday for staff training. Regular hours resume on Saturday, and all borrowed items remain due on their original dates.",
    responseA: {
      id: "item-3-a",
      content:
        "The library closes early on Friday for training and reopens normally on Saturday, with no change to due dates.",
    },
    responseB: {
      id: "item-3-b",
      content: "The library is closing.",
    },
  },
  {
    id: "item-4",
    title: "Long advice response",
    source: "synthetic",
    prompt: "Give advice on running a human review queue.",
    responseA: {
      id: "item-4-a",
      content: longResponse,
    },
    responseB: {
      id: "item-4-b",
      content:
        "Keep items independent, show the prompt beside the responses, save after every item and let reviewers skip.",
    },
  },
  {
    id: "item-5",
    title: "Empty response",
    source: "synthetic",
    prompt: "Name one primary colour.",
    responseA: {
      id: "item-5-a",
      content: "",
    },
    responseB: {
      id: "item-5-b",
      content: "Red is a primary colour in the subtractive model used for printing, and blue is another.",
    },
  },
  {
    id: "item-6",
    title: "Format as a list",
    source: "synthetic",
    prompt: "List three fruits, one per line, with no other text.",
    responseA: {
      id: "item-6-a",
      content: "Apple\nPear\nPlum",
    },
    responseB: {
      id: "item-6-b",
      content: "Here are three fruits you might enjoy: apples, pears and plums.",
    },
  },
];

/** Starting statuses for the queue's three states. */
export const reviewQueueStatusFixtures: Readonly<Record<string, ReviewStatuses>> = {
  fresh: {},
  "partly-done": {
    "item-1": "completed",
    "item-2": "skipped",
    "item-3": "completed",
  },
  finished: Object.fromEntries(
    reviewQueueFixtures.map((item) => [item.id, "completed" as const])
  ),
};
