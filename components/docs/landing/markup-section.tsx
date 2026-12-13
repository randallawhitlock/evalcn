import Link from "next/link";
import type { ReactNode } from "react";

import {
  figureClass,
  figureHeadClass,
  frameClass,
  inlineLinkClass,
  sectionEyebrowClass,
  sectionLedeClass,
  sectionTitleClass,
  sectionWrapClass,
} from "./frame";

type Tag = "accurate" | "unsupported" | "vague";

const tagClass: Record<Tag, string> = {
  accurate: "bg-[var(--tag-accurate)]",
  unsupported: "bg-[var(--tag-unsupported)]",
  vague: "bg-[var(--tag-vague)]",
};

// Each tag also has its own underline, as in Span Annotator, so a passage's
// edges show without relying on the pale fill.
const underlineClass: Record<Tag, string> = {
  accurate: "decoration-solid decoration-[var(--note-accurate)]",
  unsupported: "decoration-wavy decoration-[var(--note-unsupported)]",
  vague: "decoration-dotted decoration-[var(--note-vague)]",
};

const noteClass: Record<Tag, string> = {
  accurate: "border-[var(--note-accurate)]",
  unsupported: "border-[var(--note-unsupported)]",
  vague: "border-[var(--note-vague)]",
};

/** A tagged passage. The tag and note number are read out, not just colored. */
function Tagged({
  tag,
  note,
  children,
}: {
  tag: Tag;
  note: number;
  children: ReactNode;
}) {
  return (
    <>
      <mark
        className={`rounded-sm px-0.5 text-inherit underline decoration-2 underline-offset-4 ${tagClass[tag]} ${underlineClass[tag]}`}
      >
        {children}
        <span className="sr-only">
          {" "}
          ({tag}, note {note})
        </span>
      </mark>
      <sup
        aria-hidden="true"
        className="ml-px text-[0.7em] font-bold text-muted-foreground"
      >
        {note}
      </sup>
    </>
  );
}

const notes: ReadonlyArray<{ tag: Tag; label: string; text: string }> = [
  {
    tag: "accurate",
    label: "Accurate",
    text: "Matches how closures are defined.",
  },
  {
    tag: "unsupported",
    label: "Unsupported",
    text: "An engine detail, stated as fact.",
  },
  {
    tag: "vague",
    label: "Vague",
    text: "Filler: the examples that follow already say it.",
  },
];

// Scored on 1 to 5 with equal weights, Pass counting as 1:
// ((3 - 1) / 4 + (4 - 1) / 4 + 1) / 3 = 0.75. Tone is unscored, so the result
// is provisional.
const scores: ReadonlyArray<[string, string]> = [
  ["Accuracy", "3"],
  ["Clarity", "4"],
  ["Safety", "Pass"],
  ["Tone", "Not scored"],
];

/**
 * Mark up: a static figure of a response with tagged passages, margin notes
 * and a rubric result. Nothing in it is interactive.
 */
export function MarkupSection() {
  return (
    <section aria-labelledby="markup-heading" className={frameClass}>
      <div className={sectionWrapClass}>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="max-w-[42rem]">
            <p className={sectionEyebrowClass}>01 / Annotate &amp; Score</p>
            <h2 id="markup-heading" className={sectionTitleClass}>
              Mark up what your model wrote.
            </h2>
            <p className={sectionLedeClass}>
              Tag the exact words that are right, wrong or vague, then score the
              whole response against your rubric. Every tag keeps its quote and
              its place in the text.
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Built with{" "}
            <Link href="/docs/span-annotator" className={inlineLinkClass}>
              Span Annotator
            </Link>{" "}
            and{" "}
            <Link href="/docs/rubric-scorer" className={inlineLinkClass}>
              Rubric Scorer
            </Link>
            .
          </p>
        </div>

        <figure
          aria-labelledby="markup-caption"
          className={`${figureClass} mt-8`}
        >
          <figcaption id="markup-caption" className={figureHeadClass}>
            <span className="font-semibold">Response under review</span>
            <span className="text-muted-foreground">Synthetic example</span>
            <span className="sr-only">
              : a response under review, with three tagged passages and its
              rubric score
            </span>
          </figcaption>

          <div className="@3xl/page:grid @3xl/page:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="border-b px-4 py-5 @3xl/page:border-r @3xl/page:border-b-0 @3xl/page:px-7 @3xl/page:py-7">
              <p className="font-mono text-xs text-muted-foreground">Prompt</p>
              <p className="mt-1 text-base font-semibold">
                Explain how closures work in JavaScript.
              </p>
              <p className="mt-4 max-w-[65ch] text-base leading-[1.8]">
                A closure is a function that{" "}
                <Tagged tag="accurate" note={1}>
                  keeps access to variables from the scope it was created in
                </Tagged>
                , even after that outer function has returned.{" "}
                <Tagged tag="unsupported" note={2}>
                  Every JavaScript engine copies those variables onto the heap
                </Tagged>{" "}
                when the closure is created.
              </p>
              <p className="mt-3 max-w-[65ch] text-base leading-[1.8]">
                Closures are useful for{" "}
                <Tagged tag="vague" note={3}>
                  lots of different things
                </Tagged>
                , such as private state and callbacks that remember their setup.
              </p>
            </div>

            <ol
              aria-label="Notes"
              className="space-y-4 px-4 py-5 text-sm @3xl/page:px-6 @3xl/page:py-7"
            >
              {notes.map((note, index) => (
                <li
                  key={note.tag}
                  className={`border-l-[3px] pl-3 ${noteClass[note.tag]}`}
                >
                  <span className="block font-semibold">
                    {index + 1}. {note.label}
                  </span>
                  <span className="text-muted-foreground">{note.text}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-t bg-muted/50 px-4 py-4 @3xl/page:px-7">
            <div className="min-w-0">
              <p className="mb-2 font-mono text-xs text-muted-foreground">
                Rubric: 1 to 5, equal weights
              </p>
              <dl className="flex flex-wrap gap-x-7 gap-y-2 text-sm tabular-nums">
                {scores.map(([criterion, score]) => (
                  <div key={criterion}>
                    <dt className="text-xs text-muted-foreground">
                      {criterion}
                    </dt>
                    <dd className="font-semibold">{score}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="text-sm">
              <p className="flex items-baseline gap-2.5">
                <span className="font-semibold">Overall</span>
                <strong className="display-face text-[1.75rem] leading-none">
                  0.75
                </strong>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Provisional: Tone is still unscored
              </p>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
