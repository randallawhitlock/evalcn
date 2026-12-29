"use client";

/**
 * Expected / Actual, from evalcn
 * https://github.com/randallawhitlock/evalcn
 *
 * MIT License
 *
 * Copyright (c) 2026 Randall Whitlock
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Keep this notice below "use client": the shadcn CLI drops comments above it.
 */


import { useEffect, useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import {
  DEFAULT_EXPECTED_ACTUAL_LIMITS,
  compareExpectedActual,
  describeExpectedActualIssue,
  escapeInvisible,
  type ExpectedActualLimits,
  type ExpectedActualRow,
  type JsonValue,
} from "./expected-actual-state";

export * from "./expected-actual-state";

export interface ExpectedActualProps {
  /** Table caption; also names the scroll region. */
  label: string;
  expected: JsonValue;
  actual: JsonValue;
  /** How far apart two numbers can be and still match. A finite number of 0 or more. Defaults to 0. */
  tolerance?: number | undefined;
  /** Whether matching fields start out shown. Defaults to false. */
  defaultShowMatches?: boolean | undefined;
  /** Each a positive safe integer. Defaults: DEFAULT_EXPECTED_ACTUAL_LIMITS. */
  limits?: ExpectedActualLimits | undefined;
  className?: string | undefined;
}

const numberFormat = new Intl.NumberFormat("en-US");
const formatCount = (n: number) => numberFormat.format(n);

/** The invalid alert lists this many problems, then says how many it left out. */
const MAX_SHOWN_ISSUES = 10;

/**
 * Compact JSON for a validated value, read through own descriptors so no
 * getter or inherited toJSON (an Array subclass can have one) ever runs.
 * JSON.stringify only sees primitives and keys. The output matches
 * JSON.stringify for plain JSON.
 */
function serializeJson(value: unknown): string {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const read = (key: string | number): unknown => Object.getOwnPropertyDescriptor(value, key)?.value;
  if (Array.isArray(value)) {
    const length = Object.getOwnPropertyDescriptor(value, "length")?.value;
    if (typeof length !== "number") return "[]";
    const items: string[] = [];
    for (let index = 0; index < length; index += 1) items.push(serializeJson(read(index)));
    return "[" + items.join(",") + "]";
  }
  const fields: string[] = [];
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === "string") fields.push(JSON.stringify(key) + ":" + serializeJson(read(key)));
  }
  return "{" + fields.join(",") + "}";
}

/** The first maxLength UTF-16 units, backing up one rather than splitting a surrogate pair. */
function cutText(text: string, maxLength: number): { shown: string; hidden: number } {
  if (text.length <= maxLength) return { shown: text, hidden: 0 };
  let cut = maxLength;
  // Never end on half of a \uXXXX escape (or a lone backslash): that would show a different character than the data holds.
  const partial = /(\\+)(?:u[0-9a-fA-F]{0,3})?$/.exec(text.slice(0, cut));
  const slashes = partial?.[1]?.length ?? 0;
  if (partial && slashes % 2 === 1) cut = partial.index + slashes - 1;
  const before = text.charCodeAt(cut - 1);
  const after = text.charCodeAt(cut);
  if (before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff) cut -= 1;
  return { shown: text.slice(0, cut), hidden: text.length - cut };
}

const RESULT: Record<ExpectedActualRow["status"], { glyph: string; word: string }> = {
  match: { glyph: "=", word: "Match" },
  different: { glyph: "\u2260", word: "Different" },
  missing: { glyph: "\u2212", word: "Missing" },
  unexpected: { glyph: "+", word: "Not expected" },
};

function ValueCell({ value, present, maxLength }: { value: JsonValue | undefined; present: boolean; maxLength: number }) {
  if (!present || value === undefined) {
    return <td className="min-w-[10rem] px-3 py-2 align-top text-muted-foreground">Not present</td>;
  }
  const { shown, hidden } = cutText(escapeInvisible(serializeJson(value)), maxLength);
  return (
    <td className="min-w-[10rem] px-3 py-2 align-top">
      <pre className="font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{shown}</pre>
      {hidden > 0 ? (
        <span className="text-xs text-muted-foreground">
          {"\u2026 "}
          {formatCount(hidden)} more {hidden === 1 ? "character" : "characters"} not shown
        </span>
      ) : null}
    </td>
  );
}

export function ExpectedActual({
  label,
  expected,
  actual,
  tolerance,
  defaultShowMatches = false,
  limits,
  className,
}: ExpectedActualProps) {
  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const captionId = `${id}-caption`;
  const labelledRef = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    // The heading, where nothing is labelled by it yet.
    const shown =
      labelledRef.current?.getAttribute("aria-labelledby") ?? headingRef.current?.id;
    if (shown !== undefined && shown !== headingId && shown !== captionId) setIdsDiffer(true);
  }, [headingId, captionId]);

  const [showMatches, setShowMatches] = useState(defaultShowMatches);
  const maxRowsLimit = limits?.maxRows;
  const maxValueLimit = limits?.maxValueLength;
  const maxNodesLimit = limits?.maxNodes;

  const result = useMemo(
    () =>
      compareExpectedActual(expected, actual, {
        tolerance,
        limits: { maxNodes: maxNodesLimit, maxRows: maxRowsLimit, maxValueLength: maxValueLimit },
      }),
    [expected, actual, tolerance, maxNodesLimit, maxRowsLimit, maxValueLimit],
  );

  const rootClass = cn("@container rounded-xl border bg-card text-card-foreground", className);
  const heading = (
    <h2 ref={headingRef} id={headingId} className="text-base font-semibold">
      {label}
    </h2>
  );

  if (result.status === "invalid") {
    return (
      <section ref={labelledRef} data-slot="expected-actual" aria-labelledby={headingId} className={rootClass}>
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <div role="alert" className="space-y-1 text-sm text-destructive">
            {result.issues.slice(0, MAX_SHOWN_ISSUES).map((issue, index) => (
              <p key={index}>{describeExpectedActualIssue(issue)}</p>
            ))}
            {result.issues.length > MAX_SHOWN_ISSUES ? (
              <p>
                And {formatCount(result.issues.length - MAX_SHOWN_ISSUES)} more{" "}
                {result.issues.length - MAX_SHOWN_ISSUES === 1 ? "problem" : "problems"} not shown.
              </p>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  if (result.status === "too-large") {
    return (
      <section ref={labelledRef} data-slot="expected-actual" aria-labelledby={headingId} className={rootClass}>
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <p role="alert" className="text-sm text-destructive">
            Too large to compare here: more than {formatCount(result.maxNodes)} values. Raise{" "}
            <code>limits.maxNodes</code> or compare it elsewhere.
          </p>
        </div>
      </section>
    );
  }

  const { counts, matches } = result;
  const maxRows = maxRowsLimit ?? DEFAULT_EXPECTED_ACTUAL_LIMITS.maxRows;
  const maxValueLength = maxValueLimit ?? DEFAULT_EXPECTED_ACTUAL_LIMITS.maxValueLength;
  const differences = counts.different + counts.missing + counts.unexpected;
  const parts: string[] = [];
  if (counts.different > 0) parts.push(`${formatCount(counts.different)} different`);
  if (counts.missing > 0) parts.push(`${formatCount(counts.missing)} missing`);
  if (counts.unexpected > 0) parts.push(`${formatCount(counts.unexpected)} not expected`);
  const differenceText =
    differences === 0
      ? "No differences."
      : `${formatCount(differences)} ${differences === 1 ? "difference" : "differences"}: ${parts.join(", ")}.`;
  const matchText = `${formatCount(counts.match)} ${counts.match === 1 ? "field matches" : "fields match"}.`;

  const view = showMatches ? result.rows : result.rows.filter((row) => row.status !== "match");
  const visible = view.length > maxRows ? view.slice(0, maxRows) : view;

  return (
    <section data-slot="expected-actual" className={rootClass}>
      <div className="space-y-3 p-4 @min-[32rem]:p-6">
        {heading}
        <p className="text-sm">
          <strong className="font-semibold">{matches ? "Matches." : "Doesn't match."}</strong>{" "}
          <span className="text-muted-foreground">
            {differenceText} {matchText}
          </span>
        </p>
        {counts.match > 0 ? (
          <button
            type="button"
            aria-pressed={showMatches}
            onClick={() => setShowMatches((on) => !on)}
            className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card aria-pressed:bg-muted"
          >
            <span
              aria-hidden="true"
              className="mr-2 inline-flex size-4 items-center justify-center rounded-[3px] border border-current align-text-bottom"
            >
              {showMatches ? (
                <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M2.5 6.5 5 9l4.5-6" />
                </svg>
              ) : null}
            </span>
            Show matching fields ({formatCount(counts.match)})
          </button>
        ) : null}
      </div>
      {view.length === 0 ? (
        <p className="px-4 pb-4 text-sm @min-[32rem]:px-6 @min-[32rem]:pb-6">Every field matches.</p>
      ) : (
        <>
          <div
            ref={(element) => {
              labelledRef.current = element;
            }}
            role="region"
            aria-labelledby={captionId}
            tabIndex={0}
            className="relative overflow-x-auto focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <table className="w-full border-collapse text-sm">
              <caption id={captionId} className="sr-only">
                {label}
              </caption>
              <thead>
                <tr className="border-y">
                  <th scope="col" className="sticky left-0 z-10 min-w-[7rem] bg-card px-3 py-2 text-left font-medium [overflow-wrap:anywhere] text-muted-foreground">
                    Field
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground">
                    Expected
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground">
                    Actual
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground">
                    Result
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const outcome = RESULT[row.status];
                  const differs = row.status !== "match";
                  return (
                    <tr key={row.pointer} className={cn("border-b", differs && "bg-muted/60")}>
                      <th
                        scope="row"
                        className={cn(
                          "sticky left-0 z-10 px-3 py-2 text-left align-top font-mono text-xs font-medium min-w-[7rem] [overflow-wrap:anywhere]",
                          differs ? "bg-[color-mix(in_oklab,var(--muted)_60%,var(--card))]" : "bg-card",
                        )}
                      >
                        {row.path}
                      </th>
                      <ValueCell
                        value={row.status === "unexpected" ? undefined : row.expected}
                        present={row.status !== "unexpected"}
                        maxLength={maxValueLength}
                      />
                      <ValueCell
                        value={row.status === "missing" ? undefined : row.actual}
                        present={row.status !== "missing"}
                        maxLength={maxValueLength}
                      />
                      <td className="px-3 py-2 align-top whitespace-nowrap">
                        <span aria-hidden="true" className="mr-1.5 font-mono">
                          {outcome.glyph}
                        </span>
                        {outcome.word}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {view.length > maxRows ? (
            <p className="px-4 py-3 text-sm text-muted-foreground @min-[32rem]:px-6">
              Showing the first {formatCount(maxRows)} of {formatCount(view.length)} rows.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
