import type { Rubric } from "../registry/evalcn/ui/rubric-scorer-scoring";
import { optionalNumberRubric } from "./rubrics";
import type { WorkbenchItem } from "../registry/evalcn/ui/human-review-workbench";

/**
 * Synthetic items for the Human Review Workbench demo and end-to-end
 * harness. Every prompt, response, rubric and criterion below was written
 * for this file and is invented. None of it is real model output, and none
 * of it represents a benchmark result.
 */

export const workbenchMetadata = {
  source: "synthetic",
  note: "Synthetic items for the Human Review Workbench. Not real model output or benchmark results.",
} as const;

export const workbenchRubric: Rubric = {
  id: "synthetic-answer-quality-v1",
  label: "Answer quality (synthetic)",
  criteria: [
    {
      id: "clarity",
      kind: "numeric",
      label: "Clarity",
      description: "How easy the answer is to follow.",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      anchors: [
        { value: 1, label: "Confusing", description: "Hard to follow." },
        { value: 5, label: "Clear", description: "Easy to follow." },
      ],
    },
    {
      id: "cites-source",
      kind: "boolean",
      label: "Cites a source",
      scores: { true: 1, false: 0 },
    },
    {
      id: "tone",
      kind: "numeric",
      label: "Tone",
      description: "Optional. How well the register suits the question.",
      min: 1,
      max: 3,
      direction: "higher-is-better",
      required: false,
    },
  ],
};

export const workbenchItems: readonly WorkbenchItem[] = [
  {
    id: "wb-pair-1",
    revision: "r1",
    kind: "pairwise",
    title: "Pack for a day hike",
    prompt: "List three things to pack for a day hike.",
    responseA: {
      id: "wb-pair-1-a",
      label: "Response A",
      content: "Water, a snack and a rain jacket.",
    },
    responseB: {
      id: "wb-pair-1-b",
      label: "Response B",
      content: "Bring a hat, sunscreen and a paper map.",
    },
  },
  {
    id: "wb-pair-2",
    revision: "r1",
    kind: "pairwise",
    title: "Explain a rainbow",
    prompt: "Explain in one sentence why a rainbow has colors.",
    responseA: {
      id: "wb-pair-2-a",
      label: "Response A",
      content: "Raindrops bend and split sunlight into its colors.",
    },
    responseB: {
      id: "wb-pair-2-b",
      label: "Response B",
      content: "Rainbows are painted on the sky by morning mist.",
    },
    criteria: [
      {
        id: "accuracy",
        label: "Accuracy",
        description: "Which response is more factually correct?",
      },
    ],
  },
  {
    id: "wb-pair-3",
    revision: "r1",
    kind: "pairwise",
    title: "Thank a neighbor",
    prompt: "Write one sentence thanking a neighbor for watering your plants.",
    responseA: {
      id: "wb-pair-3-a",
      label: "Response A",
      content: "Thanks for watering my plants while I was away.",
    },
    responseB: {
      id: "wb-pair-3-b",
      label: "Response B",
      content: "Thank you so much for looking after my plants, they look wonderful.",
    },
  },
  {
    id: "wb-rubric-1",
    revision: "r1",
    kind: "rubric",
    prompt: "Why is the sky blue?",
    response: {
      id: "wb-rubric-1-r",
      label: "Response",
      content:
        "Air scatters short blue wavelengths of sunlight more than long red ones, so blue reaches your eyes from every direction.",
    },
    rubric: workbenchRubric,
  },
  {
    id: "wb-rubric-2",
    revision: "r1",
    kind: "rubric",
    prompt: "What does a thermostat do?",
    response: {
      id: "wb-rubric-2-r",
      label: "Response",
      content:
        "It senses the room temperature and switches heating or cooling on and off to hold the temperature you set.",
    },
    rubric: workbenchRubric,
  },
];

/**
 * Items whose rubric has no required criterion, so a reviewer with nothing to
 * note can save one without touching it. Kept apart from workbenchItems so the
 * demo and its counts stay as they are; the end-to-end harness loads it with
 * items=optional.
 */
export const workbenchOptionalItems: readonly WorkbenchItem[] = [
  {
    id: "wb-optional-1",
    revision: "r1",
    kind: "rubric",
    prompt: "Name one primary color.",
    response: {
      id: "wb-optional-1-r",
      label: "Response",
      content: "Red is a primary color.",
    },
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
      ],
    },
  },
  {
    id: "wb-optional-2",
    revision: "r1",
    kind: "rubric",
    prompt: "Name one even number.",
    response: {
      id: "wb-optional-2-r",
      label: "Response",
      content: "Four is an even number.",
    },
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
      ],
    },
  },
];

/**
 * Two items that share one rubric with an optional typed number, so the
 * end-to-end harness can check that nothing typed for one item shows on the
 * next. Loaded with items=number.
 */
export const workbenchNumberItems: readonly WorkbenchItem[] = [1, 2].map((n) => ({
  id: `wb-number-${n}`,
  revision: "r1",
  kind: "rubric" as const,
  prompt: `Rewrite headline ${n} so it is shorter.`,
  response: {
    id: `wb-number-${n}-r`,
    label: "Response",
    content: `Shorter headline ${n}.`,
  },
  rubric: optionalNumberRubric,
}));
