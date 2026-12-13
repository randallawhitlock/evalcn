import Link from "next/link";
import type { ReactNode } from "react";

import { frameClass, linkClass } from "./frame";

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
    <section
      aria-labelledby="markup-heading"
      className="bg-muted py-16 @3xl/page:py-20"
    >
      <div
        className={`${frameClass} grid items-start gap-10 @5xl/page:grid-cols-[21rem_minmax(0,1fr)] @5xl/page:gap-14`}
      >
        <div>
          <h2
            id="markup-heading"
            className="display-face text-[2.25rem] leading-none text-balance @3xl/page:text-[3rem]"
          >
            Mark up what your model wrote.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
            Tag the exact words that are right, wrong or vague, then score the
            whole response against your rubric. Every tag keeps its quote and
            its place in the text.
          </p>
          <p className="mt-5 text-muted-foreground">
            Built with{" "}
            <Link href="/docs/span-annotator" className={linkClass}>
              Span Annotator
            </Link>{" "}
            and{" "}
            <Link href="/docs/rubric-scorer" className={linkClass}>
              Rubric Scorer
            </Link>
            .
          </p>
        </div>

        <figure
          aria-labelledby="markup-caption"
          className="relative mt-3 rounded-lg bg-card shadow-[0_1px_0_var(--border),0_24px_60px_-30px_rgb(20_30_60/0.35)] @3xl/page:grid @3xl/page:grid-cols-[minmax(0,1fr)_13.5rem] dark:shadow-[0_1px_0_var(--border),0_24px_60px_-30px_rgb(0_0_0/0.8)]"
        >
          <figcaption
            id="markup-caption"
            className="absolute -top-3 left-6 rounded-full bg-foreground px-3 py-0.5 text-xs font-bold text-background"
          >
            Synthetic example
            <span className="sr-only">
              : a response under review, with three tagged passages and its
              rubric score
            </span>
          </figcaption>

          <div className="border-b border-dashed px-5 pt-8 pb-6 @3xl/page:border-r @3xl/page:border-b-0 @3xl/page:px-9 @3xl/page:pb-9">
            <p className="text-sm text-muted-foreground">Prompt</p>
            <p className="mt-1 text-lg font-bold">
              Explain how closures work in JavaScript.
            </p>
            <p className="mt-4 text-lg leading-[1.75]">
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
            <p className="mt-3 text-lg leading-[1.75]">
              Closures are useful for{" "}
              <Tagged tag="vague" note={3}>
                lots of different things
              </Tagged>
              , such as private state and callbacks that remember their setup.
            </p>
          </div>

          <div className="space-y-4 px-5 py-6 text-sm @3xl/page:py-8">
            <ol aria-label="Notes" className="space-y-4">
              {notes.map((note, index) => (
                <li
                  key={note.tag}
                  className={`border-l-[3px] pl-2.5 ${noteClass[note.tag]}`}
                >
                  <span className="block font-bold">
                    {index + 1} {note.label}
                  </span>
                  {note.text}
                </li>
              ))}
            </ol>

            <div className="border-t pt-4">
              <p className="mb-2 text-xs text-muted-foreground">
                Rubric: 1 to 5, equal weights
              </p>
              <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-1 tabular-nums">
                {scores.map(([criterion, score]) => (
                  <div key={criterion} className="contents">
                    <dt className="text-muted-foreground">{criterion}</dt>
                    <dd className="text-right font-bold">{score}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 flex items-baseline gap-2">
                <span className="font-bold">Overall</span>
                <strong className="display-face text-[2rem] leading-none">
                  0.75
                </strong>
              </p>
              <p className="mt-1 text-xs leading-snug text-muted-foreground">
                Provisional: Tone is still unscored
              </p>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
