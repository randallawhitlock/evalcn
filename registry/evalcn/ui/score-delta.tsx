"use client";

/**
 * Score Delta, from evalcn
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

import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import {
  describeScoreDeltaError,
  formatShare,
  getScoreDelta,
  type ScoreDeltaDirection,
  type ScoreDeltaRelative,
  type ScoreDeltaVerdict,
} from "./score-delta-state";

export * from "./score-delta-state";

interface ScoreDeltaCommonProps {
  label: string;
  /** The metric's number. Not a judgment: Score Delta has no mode and no onValueChange. */
  value: number | null;
  baseline: number | null;
  direction: ScoreDeltaDirection;
  /** In the value's own units (a fraction for shares). Default 0. */
  tolerance?: number | undefined;
  /** Default "baseline". */
  baselineLabel?: string | undefined;
  /** Default "inline". */
  layout?: "inline" | "tile" | undefined;
  className?: string | undefined;
}

export type ScoreDeltaProps = ScoreDeltaCommonProps &
  (
    | {
        kind: "share";
        /** An integer from 0 to 4. Default 1. */
        precision?: number | undefined;
        format?: ((value: number) => string) | undefined;
        formatChange?: undefined;
        showRelative?: undefined;
      }
    | {
        kind: "number";
        format: (value: number) => string;
        formatChange?: ((delta: number) => string) | undefined;
        /** Display only: the relative change is always computed. */
        showRelative?: boolean | undefined;
        precision?: undefined;
      }
  );

const MINUS = "−";
// The glyph shows which way the value moved, not whether that is good: a fall on a lower-is-better metric is ▼ "better".
function glyphFor(verdict: ScoreDeltaVerdict, delta: number): string {
  if (verdict === "unchanged") return "=";
  return delta > 0 ? "▲" : "▼";
}

// A metric's name can be one long word, such as a path or a key. Not
// `anywhere`, which would let a table column shrink to a few letters.
const wrapClass = "[overflow-wrap:break-word]";

function sign(n: number): string {
  return n < 0 ? MINUS : "+";
}

// A fixed locale, so the server and the browser write the same text.
const percentFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function describeRelative(relative: ScoreDeltaRelative): { inline: string; sentence: string | null } {
  if (relative.status === "available") {
    const percent = Math.abs(relative.value) * 100;
    const shown = percent.toFixed(1) === "0.0" ? "<0.1" : percentFormat.format(Number(percent.toFixed(1)));
    return { inline: ` (${sign(relative.value)}${shown}%)`, sentence: null };
  }
  if (relative.status === "unavailable") {
    const why = relative.reason === "zero-baseline" ? "zero baseline" : "too large to show";
    return { inline: "", sentence: `Relative change unavailable (${why})` };
  }
  return { inline: "", sentence: null };
}

export function ScoreDelta(props: ScoreDeltaProps): React.JSX.Element {
  const { label, value, baseline, kind, direction, tolerance, className } = props;
  const baselineLabel = props.baselineLabel ?? "baseline";
  const layout = props.layout ?? "inline";
  const precision = props.kind === "share" ? props.precision : undefined;
  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const labelId = `${id}-label`;
  const labelledRef = useRef<HTMLDivElement>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    const labelled = labelledRef.current;
    if (labelled && labelled.getAttribute("aria-labelledby") !== labelId) {
      setIdsDiffer(true);
    }
  }, [labelId]);

  const result = getScoreDelta({ label, value, baseline, kind, direction, tolerance, precision });
  const name = typeof label === "string" && label.trim() !== "" ? label : "";

  const formatValue = (n: number): string =>
    props.kind === "share" ? (props.format ?? ((v: number) => formatShare(v, precision)))(n) : props.format(n);

  if (result.status === "invalid") {
    const messages = result.errors.map((e) => describeScoreDeltaError(e, name));
    const heading = `Can't show ${name === "" ? "this metric" : name}:`;
    if (layout === "tile") {
      return (
        <div role="alert" className={cn("@container space-y-1 rounded-xl border border-destructive bg-card p-4 text-sm text-destructive", wrapClass, className)}>
          {messages.map((m, i) => (
            <p key={i}>{i === 0 ? `${heading} ${m}` : m}</p>
          ))}
        </div>
      );
    }
    return <span className={cn(wrapClass, className)}>{`${heading} ${messages[0]}`}</span>;
  }

  const baselineText =
    result.status === "compared" ? formatValue(result.baseline) : baseline === null ? null : formatValue(baseline);

  let changeText = "";
  let relativeInline = "";
  let relativeSentence: string | null = null;
  let verdict: ScoreDeltaVerdict | null = null;
  if (result.status === "compared") {
    verdict = result.verdict;
    if (verdict === "unchanged") {
      changeText = "no change";
    } else {
      const { delta } = result;
      if (props.kind === "share") {
        const p = precision ?? 1;
        const amount = result.belowPrecision
          ? `<${(10 ** -p).toFixed(p)}`
          : (Math.abs(delta) * 100).toFixed(p);
        changeText = `${sign(delta)}${amount} pts`;
      } else {
        changeText = props.formatChange
          ? props.formatChange(delta)
          : `${sign(delta)}${props.format(Math.abs(delta))}`;
      }
      if (props.kind === "number" && props.showRelative) {
        const r = describeRelative(result.relative);
        relativeInline = r.inline;
        relativeSentence = r.sentence;
      }
    }
  }

  const tint =
    verdict === "better"
      ? "text-[var(--evalcn-delta-better)]"
      : verdict === "worse"
        ? "text-[var(--evalcn-delta-worse)]"
        : "";

  if (layout === "inline") {
    if (result.status === "no-value") {
      return <span className={cn(wrapClass, className)}>{`${name}: No result`}</span>;
    }
    if (result.status === "no-baseline") {
      return <span className={cn(wrapClass, className)}>{`${name} ${formatValue(result.value)}, No baseline`}</span>;
    }
    return (
      <span className={cn(wrapClass, tint, className)}>
        {`${name} ${formatValue(result.value)}, ${changeText}${relativeInline} from ${baselineLabel} ${baselineText}, `}
        <span aria-hidden="true">{glyphFor(result.verdict, result.delta)}</span>
        {` ${result.verdict}`}
        {relativeSentence ? `. ${relativeSentence}` : null}
      </span>
    );
  }

  const baselineLine =
    result.status === "no-baseline"
      ? "No baseline"
      : baselineText === null
        ? null
        : `${baselineLabel.charAt(0).toUpperCase()}${baselineLabel.slice(1)} ${baselineText}`;

  return (
    <div
      ref={labelledRef}
      role="group"
      aria-labelledby={labelId}
      className={cn("@container h-full space-y-1 rounded-xl border bg-card p-4 text-card-foreground", wrapClass, className)}
    >
      <h3 id={labelId} className="text-sm font-medium text-muted-foreground">
        {name}
      </h3>
      <p className="text-2xl font-semibold tabular-nums @xs:text-3xl">
        {result.status === "no-value" ? "No result" : formatValue(result.value)}
      </p>
      {result.status === "compared" && verdict !== null ? (
        <p className={cn("text-sm font-medium", tint)}>
          <span aria-hidden="true">{glyphFor(verdict, result.delta)}</span> {`${changeText}${relativeInline}, ${verdict}`}
        </p>
      ) : null}
      {relativeSentence ? <p className="text-sm text-muted-foreground">{relativeSentence}</p> : null}
      {baselineLine ? <p className="text-sm text-muted-foreground">{baselineLine}</p> : null}
    </div>
  );
}
