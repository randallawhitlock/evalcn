// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Model Leaderboard, from evalcn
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

export type MetricDirection = "higher-is-better" | "lower-is-better";

export type SortOrder = "ascending" | "descending";

export interface LeaderboardMetric {
  id: string;
  label: string;
  direction: MetricDirection;
  format: (value: number) => string;
}

export interface LeaderboardInterval {
  lower: number;
  upper: number;
}

export interface LeaderboardMetricValue {
  value: number | null;
  interval: LeaderboardInterval | null;
}

export interface LeaderboardEntry {
  id: string;
  label: string;
  /** 1-based competition rank from the consumer: 1, 2, 2, 4. */
  rank: number;
  /** Non-negative integer, or null when unknown. */
  sampleCount: number | null;
  metrics: Readonly<Record<string, LeaderboardMetricValue | undefined>>;
  /** null: the entry is new. Omitted: unknown. */
  previousRank?: number | null | undefined;
}

export interface LeaderboardSort {
  metricId: string;
  order: SortOrder;
}

export type LeaderboardConfigError =
  | { type: "invalid-entry-id"; index: number }
  | { type: "duplicate-entry-id"; entryId: string }
  | { type: "invalid-metric-id"; index: number }
  | { type: "duplicate-metric-id"; metricId: string }
  | { type: "invalid-rank"; entryId: string; expected: readonly number[] }
  | { type: "invalid-previous-rank"; entryId: string }
  | { type: "invalid-sample-count"; entryId: string }
  | { type: "invalid-entry-metrics"; entryId: string }
  | { type: "invalid-metric-value"; entryId: string; metricId: string }
  | { type: "invalid-direction"; metricId: string }
  | { type: "unknown-metric"; entryId: string; metricId: string }
  | { type: "non-finite-value"; entryId: string; metricId: string }
  | { type: "invalid-interval"; entryId: string; metricId: string }
  | { type: "interval-without-value"; entryId: string; metricId: string }
  | { type: "unknown-plot-metric"; metricId: string }
  | { type: "unknown-sort-metric"; metricId: string };

function isValidId(id: unknown): id is string {
  return typeof id === "string" && id.trim() !== "";
}

/** Own-key read, so ids such as "toString" or "constructor" never reach Object.prototype. */
export function getEntryMetric(entry: LeaderboardEntry, metricId: string): LeaderboardMetricValue | undefined {
  return Object.prototype.hasOwnProperty.call(entry.metrics, metricId) ? entry.metrics[metricId] : undefined;
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

/** Reports every problem with the configuration. The component never repairs or ranks anything itself. */
export function validateLeaderboard(input: {
  entries: readonly LeaderboardEntry[];
  metrics: readonly LeaderboardMetric[];
  plotMetricId?: string | undefined;
  sort?: LeaderboardSort | null | undefined;
}): readonly LeaderboardConfigError[] {
  const { entries, metrics, plotMetricId, sort } = input;
  const errors: LeaderboardConfigError[] = [];

  const entryIds = new Set<string>();
  const reportedEntryIds = new Set<string>();
  entries.forEach((entry, index) => {
    if (!isValidId(entry.id)) {
      errors.push({ type: "invalid-entry-id", index });
    } else if (entryIds.has(entry.id)) {
      if (!reportedEntryIds.has(entry.id)) {
        reportedEntryIds.add(entry.id);
        errors.push({ type: "duplicate-entry-id", entryId: entry.id });
      }
    } else {
      entryIds.add(entry.id);
    }
  });

  const metricIds = new Set<string>();
  const reportedMetricIds = new Set<string>();
  metrics.forEach((metric, index) => {
    if (!isValidId(metric.id)) {
      errors.push({ type: "invalid-metric-id", index });
    } else if (metricIds.has(metric.id)) {
      if (!reportedMetricIds.has(metric.id)) {
        reportedMetricIds.add(metric.id);
        errors.push({ type: "duplicate-metric-id", metricId: metric.id });
      }
    } else {
      metricIds.add(metric.id);
    }
    if (metric.direction !== "higher-is-better" && metric.direction !== "lower-is-better") {
      errors.push({ type: "invalid-direction", metricId: String(metric.id) });
    }
  });

  let rankChecked = true;
  entries.forEach((entry, index) => {
    if (rankChecked) {
      const previous = entries[index - 1]?.rank ?? null;
      const allowed = previous === null ? [1] : [previous, index + 1];
      if (!allowed.includes(entry.rank)) {
        rankChecked = false;
        errors.push({ type: "invalid-rank", entryId: entry.id, expected: allowed });
      }
    }

    const { previousRank, sampleCount } = entry;
    if (typeof previousRank === "number" && !isPositiveInteger(previousRank)) {
      errors.push({ type: "invalid-previous-rank", entryId: entry.id });
    }
    if (sampleCount !== null && !(typeof sampleCount === "number" && Number.isInteger(sampleCount) && sampleCount >= 0)) {
      errors.push({ type: "invalid-sample-count", entryId: entry.id });
    }

    const entryMetrics: unknown = entry.metrics;
    if (typeof entryMetrics !== "object" || entryMetrics === null || Array.isArray(entryMetrics)) {
      errors.push({ type: "invalid-entry-metrics", entryId: entry.id });
      return;
    }

    for (const [metricId, metricValue] of Object.entries(entry.metrics)) {
      if (metricValue === undefined) continue;
      if (typeof metricValue !== "object" || metricValue === null) {
        errors.push({ type: "invalid-metric-value", entryId: entry.id, metricId });
        continue;
      }
      if (!metricIds.has(metricId)) {
        errors.push({ type: "unknown-metric", entryId: entry.id, metricId });
        continue;
      }
      const { value } = metricValue;
      const interval = metricValue.interval ?? null;
      if (value !== null && !Number.isFinite(value)) {
        errors.push({ type: "non-finite-value", entryId: entry.id, metricId });
        continue;
      }
      if (interval === null) continue;
      if (value === null) {
        errors.push({ type: "interval-without-value", entryId: entry.id, metricId });
      } else if (
        !Number.isFinite(interval.lower) ||
        !Number.isFinite(interval.upper) ||
        interval.lower > interval.upper
      ) {
        errors.push({ type: "invalid-interval", entryId: entry.id, metricId });
      }
    }
  });

  if (plotMetricId !== undefined && !metricIds.has(plotMetricId)) {
    errors.push({ type: "unknown-plot-metric", metricId: plotMetricId });
  }
  if (sort && !metricIds.has(sort.metricId)) {
    errors.push({ type: "unknown-sort-metric", metricId: sort.metricId });
  }

  return errors;
}

export function describeLeaderboardError(error: LeaderboardConfigError): string {
  switch (error.type) {
    case "invalid-entry-id":
      return `Entry ${error.index + 1} has no id.`;
    case "duplicate-entry-id":
      return `Two entries share the id "${error.entryId}".`;
    case "invalid-metric-id":
      return `Metric ${error.index + 1} has no id.`;
    case "duplicate-metric-id":
      return `Two metrics share the id "${error.metricId}".`;
    case "invalid-rank":
      return `The rank of "${error.entryId}" should be ${error.expected.join(" or ")}, using competition ranking (1, 2, 2, 4).`;
    case "invalid-previous-rank":
      return `The previous rank of "${error.entryId}" isn't a positive whole number.`;
    case "invalid-sample-count":
      return `The sample count of "${error.entryId}" isn't a whole number of zero or more.`;
    case "invalid-entry-metrics":
      return `The metrics of "${error.entryId}" have to be an object that maps metric ids to values.`;
    case "invalid-metric-value":
      return `The value of "${error.metricId}" for "${error.entryId}" has to be an object with a value and an interval.`;
    case "invalid-direction":
      return `The metric "${error.metricId}" has to be higher-is-better or lower-is-better.`;
    case "unknown-metric":
      return `"${error.entryId}" has a value for a metric that isn't listed: "${error.metricId}".`;
    case "non-finite-value":
      return `The value of "${error.metricId}" for "${error.entryId}" isn't a finite number.`;
    case "invalid-interval":
      return `The interval of "${error.metricId}" for "${error.entryId}" is reversed or isn't finite.`;
    case "interval-without-value":
      return `"${error.entryId}" has an interval for "${error.metricId}" but no value.`;
    case "unknown-plot-metric":
      return `The plot uses a metric that isn't listed: "${error.metricId}".`;
    case "unknown-sort-metric":
      return `The leaderboard is sorted by a metric that isn't listed: "${error.metricId}".`;
  }
}

function getMetricNumber(entry: LeaderboardEntry, metricId: string): number | null {
  const value = getEntryMetric(entry, metricId)?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Stable; null or absent values last in both orders; never touches rank. */
export function sortLeaderboardEntries(
  entries: readonly LeaderboardEntry[],
  sort: LeaderboardSort | null,
): readonly LeaderboardEntry[] {
  if (sort === null) return [...entries];
  const sign = sort.order === "ascending" ? 1 : -1;
  return entries
    .map((entry, index) => ({ entry, index, value: getMetricNumber(entry, sort.metricId) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return sign * (a.value - b.value) || a.index - b.index;
    })
    .map((item) => item.entry);
}

/** True when another entry shares this entry's rank. */
export function isTied(entries: readonly LeaderboardEntry[], entry: LeaderboardEntry): boolean {
  return entries.some((other) => other.id !== entry.id && other.rank === entry.rank);
}

export type RankChange =
  | { kind: "up"; by: number }
  | { kind: "down"; by: number }
  | { kind: "same" }
  | { kind: "new" }
  | { kind: "unknown" };

export function getRankChange(entry: LeaderboardEntry): RankChange {
  const { previousRank, rank } = entry;
  if (previousRank === undefined) return { kind: "unknown" };
  if (previousRank === null) return { kind: "new" };
  if (previousRank > rank) return { kind: "up", by: previousRank - rank };
  if (previousRank < rank) return { kind: "down", by: rank - previousRank };
  return { kind: "same" };
}

export interface SampleCountSummary {
  min: number | null;
  max: number | null;
  differ: boolean;
  unknown: number;
}

export function summarizeSampleCounts(entries: readonly LeaderboardEntry[]): SampleCountSummary {
  let min: number | null = null;
  let max: number | null = null;
  let unknown = 0;
  for (const { sampleCount } of entries) {
    if (sampleCount === null) {
      unknown += 1;
      continue;
    }
    min = min === null ? sampleCount : Math.min(min, sampleCount);
    max = max === null ? sampleCount : Math.max(max, sampleCount);
  }
  return { min, max, differ: min !== null && max !== null && min !== max, unknown };
}

/** Shared axis for one metric: the smallest and largest of every value and bound; null when nothing is plotted. */
export function getPlotDomain(
  entries: readonly LeaderboardEntry[],
  metricId: string,
): { min: number; max: number } | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const entry of entries) {
    const value = getMetricNumber(entry, metricId);
    if (value === null) continue;
    const interval = getEntryMetric(entry, metricId)?.interval;
    const points =
      interval && Number.isFinite(interval.lower) && Number.isFinite(interval.upper)
        ? [value, interval.lower, interval.upper]
        : [value];
    for (const point of points) {
      min = Math.min(min, point);
      max = Math.max(max, point);
    }
  }
  return min <= max ? { min, max } : null;
}
