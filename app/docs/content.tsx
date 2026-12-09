import type { ReactNode } from "react";

import { PairwiseCompareDemo } from "@/components/demos/pairwise-compare-demo";
import { RubricScorerDemo } from "@/components/demos/rubric-scorer-demo";

export interface PropDoc {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: string;
  description: ReactNode;
}

export interface ConstantDoc {
  name: string;
  value: string;
  description: ReactNode;
}

export interface KeyDoc {
  /** Alternative key combinations; each combination lists its keys. */
  keys: ReadonlyArray<readonly string[]>;
  action: ReactNode;
}

export interface ComponentDoc {
  title: string;
  status: string;
  summary: string;
  example: ReactNode;
  install: {
    command: string;
    note: ReactNode;
  };
  usage: {
    code: string;
    notes: readonly ReactNode[];
  };
  props: readonly PropDoc[];
  types?: string;
  constants?: readonly ConstantDoc[];
  keyboard: {
    rows: readonly KeyDoc[];
    note?: ReactNode;
  };
  accessibility: readonly ReactNode[];
  limitations: readonly ReactNode[];
}

const pairwiseUsage = `"use client";

import { useState } from "react";

import {
  PairwiseCompare,
  type CompareResponse,
  type PairwiseDecision,
  type Preference,
} from "@/components/evalcn/pairwise-compare";

interface Pair {
  id: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

export function ReviewPair({
  pair,
  saveDecision,
}: {
  pair: Pair;
  saveDecision: (decision: PairwiseDecision) => Promise<void>;
}) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      prompt={pair.prompt}
      responseA={pair.responseA}
      responseB={pair.responseB}
      value={preference}
      onValueChange={setPreference}
      rationale={rationale}
      onRationaleChange={setRationale}
      onSubmit={saveDecision}
      onError={(error) => console.error(error)}
      blind
      showDiff
    />
  );
}

// Key by pair id so each new pair starts with fresh state:
// <ReviewPair key={pair.id} pair={pair} saveDecision={saveDecision} />`;

const pairwiseTypes = `type Preference = "a" | "b" | "tie" | "neither";

interface CompareResponse {
  id: string;
  content: string;
  label?: string;
}

interface PairwiseDecision {
  responseAId: string;
  responseBId: string;
  preference: Preference;
  rationale?: string;
}`;

const rubricScorerUsage = `"use client";

import { useState } from "react";

import {
  RubricScorer,
  type Rubric,
  type RubricScorerValue,
} from "@/components/evalcn/rubric-scorer";

const rubric: Rubric = {
  id: "support-reply-v1",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Accuracy",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      weight: 3,
    },
    {
      id: "greeting",
      kind: "boolean",
      label: "Greets by name",
      scores: { true: 1, false: 0 },
    },
  ],
};

export function ReviewReply({ reply }: { reply: { id: string; text: string } }) {
  const [value, setValue] = useState<RubricScorerValue>({});

  return (
    <RubricScorer
      key={reply.id}
      rubric={rubric}
      response={{ id: reply.id, content: reply.text }}
      value={value}
      onValueChange={setValue}
      onSubmit={async (decision) => {
        // decision.responseId is reply.id; decision.aggregate is 0 to 1, or null.
        await saveDecision(decision);
      }}
      onError={(error) => console.error(error)}
    />
  );
}

// Embedded mode: your own form owns the submit.
// <RubricScorer mode="embedded" rubric={rubric} value={value}
//   onValueChange={setValue} showValidation={attempted} />
//
// Server or client gate, the same logic the component submits with:
// import { getRubricScorerDecision } from "@/components/evalcn/rubric-scorer-scoring";
// const decision = getRubricScorerDecision(rubric, value, { responseId });`;

const rubricScorerTypes = `type CriterionAnswer =
  | { status: "unscored" }
  | { status: "not-applicable" }
  | { status: "scored"; value: number | boolean | string };

interface CriterionValue {
  answer: CriterionAnswer;
  rationale: string;
}

// Keyed by criterion id. A missing key means unscored with no rationale.
type RubricScorerValue = Readonly<Record<string, CriterionValue | undefined>>;

interface Rubric {
  id: string;
  label?: string;
  criteria: readonly RubricCriterion[]; // numeric, boolean or categorical
}

interface RubricScorerDecision {
  rubricId: string;
  responseId: string | null;
  criteria: readonly {
    criterionId: string;
    answer: CriterionAnswer;
    normalized: number | null;
    rationale?: string;
  }[];
  aggregate: number | null;
}`;

/*
 * Documentation for each published component, keyed by its registry slug.
 * The docs route renders one page per key.
 */
export const componentDocs = {
  "pairwise-compare": {
    title: "Pairwise Compare",
    status:
      "Preview. The API may still change before the first public release.",
    summary:
      "Show two responses to the same prompt side by side, highlight where they differ, and collect a reviewer's preference with an optional rationale.",
    example: <PairwiseCompareDemo />,
    install: {
      command:
        "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json",
      note: (
        <>
          The registry runs locally until the first deployment: start it with{" "}
          <code>pnpm dev</code> in the evalcn repository. With the default
          aliases the command writes{" "}
          <code>components/evalcn/pairwise-compare.tsx</code> and adds{" "}
          <code>diff</code> to your dependencies.
        </>
      ),
    },
    usage: {
      code: pairwiseUsage,
      notes: [
        <>
          The component is fully controlled. Your application owns the
          preference, the rationale and what happens to a submitted decision.
        </>,
        <>
          When the pair changes, key the component by the pair id and reset
          or re-associate the preference and rationale, so nothing from the
          previous pair carries over.
        </>,
        <>
          It renders its own <code>&lt;form&gt;</code>. Do not nest it inside
          another form.
        </>,
      ],
    },
    props: [
      {
        name: "prompt",
        type: "string",
        required: false,
        description: "The prompt both responses answer, shown above them.",
      },
      {
        name: "responseA",
        type: "CompareResponse",
        required: true,
        description: (
          <>
            The first response. Its <code>id</code> is returned as{" "}
            <code>responseAId</code>.
          </>
        ),
      },
      {
        name: "responseB",
        type: "CompareResponse",
        required: true,
        description: (
          <>
            The second response. Its <code>id</code> is returned as{" "}
            <code>responseBId</code>.
          </>
        ),
      },
      {
        name: "value",
        type: "Preference | null",
        required: true,
        description: (
          <>
            The selected preference: <code>&quot;a&quot;</code>,{" "}
            <code>&quot;b&quot;</code>, <code>&quot;tie&quot;</code> or{" "}
            <code>&quot;neither&quot;</code>, and <code>null</code> before a
            choice.
          </>
        ),
      },
      {
        name: "onValueChange",
        type: "(value: Preference | null) => void",
        required: true,
        description: "Called when the reviewer picks a preference.",
      },
      {
        name: "rationale",
        type: "string",
        required: true,
        description: "The current rationale text.",
      },
      {
        name: "onRationaleChange",
        type: "(value: string) => void",
        required: true,
        description: "Called on every edit to the rationale.",
      },
      {
        name: "onSubmit",
        type: "(decision: PairwiseDecision) => void | Promise<void>",
        required: true,
        description: (
          <>
            Called with the decision. The rationale is trimmed and left out
            when empty. It may return a promise: further submits are ignored
            while it is pending, and if it rejects, an error message appears
            and the form stays usable for a retry.
          </>
        ),
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description: (
          <>
            Called with the error when <code>onSubmit</code> throws or its
            promise rejects, so you can log or report it.
          </>
        ),
      },
      {
        name: "blind",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Hides response labels on screen. Presentation only; see known limitations.",
      },
      {
        name: "showDiff",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Highlights the text that differs between the responses.",
      },
      {
        name: "requireRationale",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Requires a non-empty rationale before submission.",
      },
      {
        name: "layout",
        type: '"side-by-side" | "stacked" | "auto"',
        required: false,
        defaultValue: '"auto"',
        description: (
          <>
            How the responses are arranged, decided by the width of the
            component&apos;s container. <code>&quot;auto&quot;</code> stacks
            them below 42rem. <code>&quot;side-by-side&quot;</code> still
            stacks below 32rem, where two columns would be too narrow to
            read. <code>&quot;stacked&quot;</code> always stacks.
          </>
        ),
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Disables every control.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Shows the pending state from outside, for example while your own request runs. Controls are disabled while it is true.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Extra classes for the root form element.",
      },
    ],
    types: pairwiseTypes,
    // Literal copies of the exported constants: a server component cannot
    // read values exported from a "use client" module.
    constants: [
      {
        name: "DIFF_WORD_LIMIT",
        value: "20,000",
        description:
          "Largest combined length of both responses, in UTF-16 code units, that is compared word by word.",
      },
      {
        name: "DIFF_LINE_LIMIT",
        value: "200,000",
        description:
          "Largest combined length that is compared at all. Pairs between the two limits are compared line by line.",
      },
      {
        name: "DIFF_TIMEOUT_MS",
        value: "50",
        description:
          "Time budget, in milliseconds, for one comparison. A slower comparison is abandoned and the responses render without differences.",
      },
    ],
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action: "Moves to the next or previous control.",
        },
        {
          keys: [["Arrow keys"]],
          action:
            "Moves within the preference group. As in any native radio group, the preference reached is selected.",
        },
        {
          keys: [["Space"]],
          action: "Selects the focused preference.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Submits, when focus is inside the component and the form is valid.",
        },
      ],
      note: "Input method (IME) composition is never intercepted: while a composition is in progress, every key goes to the input method.",
    },
    accessibility: [
      <>
        Preferences are a native radio group inside a{" "}
        <code>&lt;fieldset&gt;</code> with a legend.
      </>,
      <>
        Differences are marked with <code>&lt;mark&gt;</code> plus visually
        hidden &ldquo;(differs)&rdquo; text, because a highlight alone is not
        announced. A status line reports how many differences were found.
      </>,
      "Submission errors appear in an alert.",
      "The layout follows the width of the component's container, not the viewport, so it adapts inside sidebars and split panes.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    limitations: [
      <>
        Blind mode is presentation-only. Labels passed as props still reach
        the browser, so a truly blind evaluation must not send model
        identities to the client at all.
      </>,
      <>
        State does not reset on its own when the pair changes. Key the
        component by the pair id and reset or re-associate the controlled
        preference and rationale.
      </>,
      <>
        It renders a <code>&lt;form&gt;</code> and must not be nested in
        another form.
      </>,
      "Responses render as plain text. Markdown and HTML are shown literally, never parsed.",
      <>
        Differences are computed word by word up to 20,000 combined
        characters, line by line up to 200,000, and not at all above that.
        Each comparison has a 50&nbsp;ms budget. When differences are not
        shown, the original text renders with a short notice.
      </>,
    ],
  },
  "rubric-scorer": {
    title: "Rubric Scorer",
    status:
      "Preview. The API may still change before the first public release.",
    summary:
      "A reviewer completes an existing rubric: anchored numeric, boolean and categorical criteria, N/A and optional answers, a rationale per criterion, and a deterministic weighted aggregate.",
    example: <RubricScorerDemo />,
    install: {
      command:
        "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/rubric-scorer.json",
      note: (
        <>
          The registry runs locally until the first deployment: start it with{" "}
          <code>pnpm dev</code> in the evalcn repository. With the default
          aliases the command writes{" "}
          <code>components/evalcn/rubric-scorer.tsx</code> and{" "}
          <code>components/evalcn/rubric-scorer-scoring.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.
        </>
      ),
    },
    usage: {
      code: rubricScorerUsage,
      notes: [
        <>
          The component is fully controlled. Your application owns the value
          and what happens to a submitted decision. The submit payload is{" "}
          <code>getRubricScorerDecision(rubric, value, {"{"} responseId {"}"})</code>
          , the same call you can make yourself.
        </>,
        <>
          The scoring functions live in{" "}
          <code>rubric-scorer-scoring.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>, so a server route can validate
          and score with the same logic.
        </>,
        <>
          Form mode renders its own <code>&lt;form&gt;</code>. In embedded
          mode there is no form and no submit button: the outer component owns
          the single form.
        </>,
        <>
          When the response changes, key the component by the response id and
          reset the value.
        </>,
      ],
    },
    props: [
      {
        name: "rubric",
        type: "Rubric",
        required: true,
        description:
          "The rubric to complete. An invalid rubric is rejected: the component lists every reason and renders no inputs.",
      },
      {
        name: "value",
        type: "RubricScorerValue",
        required: true,
        description: (
          <>
            The answers and rationales, keyed by criterion id. Start with{" "}
            <code>{"{}"}</code>.
          </>
        ),
      },
      {
        name: "onValueChange",
        type: "(value: RubricScorerValue) => void",
        required: true,
        description: "Called with the next value on every change.",
      },
      {
        name: "mode",
        type: '"form" | "embedded"',
        required: false,
        defaultValue: '"form"',
        description:
          "Form mode owns the form and submit. Embedded mode renders the criteria only.",
      },
      {
        name: "onSubmit",
        type: "(decision: RubricScorerDecision) => void | Promise<void>",
        required: true,
        description:
          "Form mode only. Called once with the decision when the rubric is complete.",
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description:
          "Form mode only. Called when onSubmit rejects. The value is kept.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description:
          "Form mode only. Shows a pending state from outside and disables the controls.",
      },
      {
        name: "showValidation",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          'Embedded mode only. Marks each unscored required criterion "Required, not scored".',
      },
      {
        name: "response",
        type: "{ id: string; content: string; label?: string }",
        required: false,
        description:
          "The response being scored, shown as plain text. Its id is carried into the decision.",
      },
      {
        name: "prompt",
        type: "string",
        required: false,
        description: "The prompt the response answers.",
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        description: "Disables every control.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Extra classes for the root element.",
      },
    ],
    types: rubricScorerTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action: "Moves to the next or previous control.",
        },
        {
          keys: [["Arrow keys"]],
          action:
            "Moves within a criterion's radio group. The answer reached is selected.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Submits in form mode, when focus is inside the component and the rubric is complete.",
        },
      ],
      note: "Input method (IME) composition is never intercepted.",
    },
    accessibility: [
      <>
        Each criterion is a <code>&lt;fieldset&gt;</code> with a legend that
        says whether it is required or optional. Answers are native radios or a
        native number input, with anchor descriptions as visible text.
      </>,
      "Aggregate, provisional state, missing results and unmapped criteria are all stated in words. A missing aggregate reads as \"No result\", never as a number.",
      "Submission errors and rubric problems appear in an alert.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    limitations: [
      <>
        An invalid rubric is never repaired. A score outside its range, or a
        categorical answer with no matching option, is reported and withholds
        the aggregate. Nothing is clamped or skipped.
      </>,
      <>
        Boolean and categorical criteria join the aggregate only through an
        explicit score mapping in the rubric. Without one they are recorded
        and left out.
      </>,
      <>
        The rubric is completed here, not built. Rubric building is a separate
        component.
      </>,
      "Two scorers with the same rubric label on one page repeat the form landmark's name (axe reports landmark-unique), so give each scorer on a page a distinct rubric label.",
      "Responses render as plain text. Markdown and HTML are shown literally, never parsed.",
    ],
  },
} satisfies Record<string, ComponentDoc>;

const docsBySlug: ReadonlyMap<string, ComponentDoc> = new Map(
  Object.entries(componentDocs)
);

export const componentSlugs: readonly string[] = [...docsBySlug.keys()];

export function getComponentDoc(slug: string): ComponentDoc | undefined {
  return docsBySlug.get(slug);
}
