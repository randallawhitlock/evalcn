// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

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
 */

export type ScoreDeltaKind = "share" | "number";

export type ScoreDeltaDirection = "higher-is-better" | "lower-is-better" | "neutral";

export type ScoreDeltaVerdict = "better" | "worse" | "higher" | "lower" | "unchanged";

export interface ScoreDeltaInput {
  label: string;
  value: number | null;
  baseline: number | null;
  kind: ScoreDeltaKind;
  direction: ScoreDeltaDirection;
  /** In the value's own units (a fraction for shares). Default 0. */
  tolerance?: number | undefined;
  /** Share only: an integer from 0 to 4. Default 1. */
  precision?: number | undefined;
}

export type ScoreDeltaError =
  | { type: "empty-label" }
  | { type: "invalid-kind" }
  | { type: "invalid-direction" }
  | { type: "non-finite"; field: "value" | "baseline" }
  | { type: "share-out-of-range"; field: "value" | "baseline" }
  | { type: "invalid-tolerance" }
  | { type: "invalid-precision" }
  /** value and baseline are finite, but value - baseline isn't. Only kind "number" can reach it. */
  | { type: "change-out-of-range" };

export type ScoreDeltaRelative =
  | { status: "available"; value: number }
  | { status: "unavailable"; reason: "zero-baseline" | "out-of-range" }
  | { status: "not-applicable" };

export type ScoreDeltaResult =
  | { status: "invalid"; errors: readonly ScoreDeltaError[] }
  | { status: "no-value" }
  | { status: "no-baseline"; value: number }
  | {
      status: "compared";
      value: number;
      baseline: number;
      delta: number;
      /** delta / |baseline| for kind "number", computed whether or not the component shows it. */
      relative: ScoreDeltaRelative;
      verdict: ScoreDeltaVerdict;
      /** Share only: |delta| in points rounds to 0 at `precision` while the verdict isn't unchanged. */
      belowPrecision: boolean;
    };

const DEFAULT_PRECISION = 1;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function validateScoreDelta(input: ScoreDeltaInput): readonly ScoreDeltaError[] {
  const errors: ScoreDeltaError[] = [];
  const { label, value, baseline, kind, direction, tolerance, precision } = input;

  if (typeof label !== "string" || label.trim() === "") errors.push({ type: "empty-label" });

  if (kind !== "share" && kind !== "number") errors.push({ type: "invalid-kind" });
  if (direction !== "higher-is-better" && direction !== "lower-is-better" && direction !== "neutral") {
    errors.push({ type: "invalid-direction" });
  }

  const fields: ReadonlyArray<readonly ["value" | "baseline", number | null]> = [
    ["value", value],
    ["baseline", baseline],
  ];
  for (const [field, v] of fields) {
    if (v === null) continue;
    if (!isFiniteNumber(v)) errors.push({ type: "non-finite", field });
    else if (kind === "share" && (v < 0 || v > 1)) errors.push({ type: "share-out-of-range", field });
  }

  if (tolerance !== undefined && (!isFiniteNumber(tolerance) || tolerance < 0)) {
    errors.push({ type: "invalid-tolerance" });
  }

  if (kind === "share" && precision !== undefined) {
    if (!isFiniteNumber(precision) || !Number.isInteger(precision) || precision < 0 || precision > 4) {
      errors.push({ type: "invalid-precision" });
    }
  }

  if (isFiniteNumber(value) && isFiniteNumber(baseline) && !Number.isFinite(value - baseline)) {
    errors.push({ type: "change-out-of-range" });
  }

  return errors;
}

export function describeScoreDeltaError(error: ScoreDeltaError, label: string): string {
  switch (error.type) {
    case "empty-label":
      return "The metric has no name.";
    case "invalid-kind":
      return `The kind for ${label} has to be "share" or "number".`;
    case "invalid-direction":
      return `The direction for ${label} has to be "higher-is-better", "lower-is-better" or "neutral".`;
    case "non-finite":
      return `The ${error.field} for ${label} isn't a finite number.`;
    case "share-out-of-range":
      return `The ${error.field} for ${label} is a share, so it has to be between 0 and 1.`;
    case "invalid-tolerance":
      return `The tolerance for ${label} has to be a finite number of 0 or more.`;
    case "invalid-precision":
      return `The precision for ${label} has to be a whole number from 0 to 4.`;
    case "change-out-of-range":
      return "The change between the value and the baseline is too large to show.";
  }
}

/** The share default format: a percent with `precision` decimals (default 1), e.g. 0.82 → "82.0%". */
export function formatShare(value: number, precision: number = DEFAULT_PRECISION): string {
  return `${(value * 100).toFixed(precision)}%`;
}

function getRelative(kind: ScoreDeltaKind, delta: number, baseline: number): ScoreDeltaRelative {
  if (kind === "share") return { status: "not-applicable" };
  if (baseline === 0) return { status: "unavailable", reason: "zero-baseline" };
  const r = delta / Math.abs(baseline);
  const percent = r * 100;
  if (Number.isFinite(r) && Number.isFinite(percent) && Math.abs(percent) < 1e21) {
    return { status: "available", value: r };
  }
  return { status: "unavailable", reason: "out-of-range" };
}

/**
 * True when the gap between two numbers is within the tolerance. A tolerance of
 * 0 is exact. Above 0, a few units of float noise are forgiven, so 0.80 vs 0.75
 * with a tolerance of 0.05 reads as unchanged.
 */
function withinTolerance(a: number, b: number, tolerance: number): boolean {
  const gap = Math.abs(a - b);
  if (tolerance === 0) return gap === 0;
  const limit = tolerance + Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), tolerance);
  return gap <= (Number.isFinite(limit) ? limit : tolerance);
}

export function getScoreDelta(input: ScoreDeltaInput): ScoreDeltaResult {
  const errors = validateScoreDelta(input);
  if (errors.length > 0) return { status: "invalid", errors };

  const { value, baseline, kind, direction } = input;
  if (value === null) return { status: "no-value" };
  if (baseline === null) return { status: "no-baseline", value };

  const tolerance = input.tolerance ?? 0;
  const precision = input.precision ?? DEFAULT_PRECISION;
  const delta = value - baseline;

  let verdict: ScoreDeltaVerdict;
  if (withinTolerance(value, baseline, tolerance)) verdict = "unchanged";
  else if (direction === "neutral") verdict = delta > 0 ? "higher" : "lower";
  else if (direction === "higher-is-better") verdict = delta > 0 ? "better" : "worse";
  else verdict = delta > 0 ? "worse" : "better";

  const belowPrecision =
    kind === "share" && verdict !== "unchanged" && (Math.abs(delta) * 100).toFixed(precision) === (0).toFixed(precision);

  return {
    status: "compared",
    value,
    baseline,
    delta,
    relative: getRelative(kind, delta, baseline),
    verdict,
    belowPrecision,
  };
}
