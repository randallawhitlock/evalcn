import type { ReactNode } from "react";

import { PairwiseCompareDemo } from "@/components/demos/pairwise-compare-demo";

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
} satisfies Record<string, ComponentDoc>;

const docsBySlug: ReadonlyMap<string, ComponentDoc> = new Map(
  Object.entries(componentDocs)
);

export const componentSlugs: readonly string[] = [...docsBySlug.keys()];

export function getComponentDoc(slug: string): ComponentDoc | undefined {
  return docsBySlug.get(slug);
}
