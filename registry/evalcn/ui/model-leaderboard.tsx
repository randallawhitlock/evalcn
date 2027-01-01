"use client";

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
 *
 * Keep this notice below "use client": the shadcn CLI drops comments above it.
 */


import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import {
  describeLeaderboardError,
  getEntryMetric,
  getPlotDomain,
  getRankChange,
  sortLeaderboardEntries,
  summarizeSampleCounts,
  validateLeaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardSort,
} from "./model-leaderboard-state";

export * from "./model-leaderboard-state";

export type ModelLeaderboardProps = {
  /** Table caption; also names the scroll region. */
  label: string;
  entries: readonly LeaderboardEntry[];
  metrics: readonly LeaderboardMetric[];
  /** The metric drawn as interval whiskers on a shared axis. No plot column without it. */
  plotMetricId?: string | undefined;
  className?: string | undefined;
} & (
  | { sort: LeaderboardSort | null; onSortChange: (sort: LeaderboardSort | null) => void }
  | { sort?: undefined; onSortChange?: undefined }
);

const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

const headerClass = "px-3 py-2 text-left font-medium text-muted-foreground";

const sortButtonClass = cn(
  "min-h-11 rounded-md px-2 text-left font-medium hover:bg-accent hover:text-accent-foreground",
  focusRing,
);

// Shapes use percentage coordinates and no viewBox, so the point stays round at any width.
const plotPadding = 6;

// Focus alone doesn't scroll a partly clipped header button into the scroll region.
function scrollIntoRegion(event: React.FocusEvent<HTMLElement>): void {
  event.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

/**
 * Every coordinate on the plot goes through here. A domain wider than
 * Number.MAX_VALUE, such as -Number.MAX_VALUE to Number.MAX_VALUE, overflows
 * max - min to Infinity, so then each term is halved first, which keeps every
 * term finite for finite inputs.
 */
function plotPosition(value: number, domain: { min: number; max: number }): string {
  const { min, max } = domain;
  if (min === max) return "50%";
  const span = max - min;
  const share = Number.isFinite(span)
    ? (value - min) / span
    : (value / 2 - min / 2) / (max / 2 - min / 2);
  return `${plotPadding + share * (100 - 2 * plotPadding)}%`;
}

function PlotCell({
  entry,
  metricId,
  domain,
}: {
  entry: LeaderboardEntry;
  metricId: string;
  domain: { min: number; max: number } | null;
}): React.JSX.Element | null {
  const metricValue = getEntryMetric(entry, metricId);
  if (!domain || !metricValue || typeof metricValue.value !== "number") return null;
  const { value, interval } = metricValue;
  const at = (n: number) => plotPosition(n, domain);
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="100%"
      height="16"
      className="block text-muted-foreground"
    >
      {interval && interval.lower !== interval.upper ? (
        <>
          <line x1={at(interval.lower)} x2={at(interval.upper)} y1="50%" y2="50%" stroke="currentColor" strokeWidth="2" />
          <line x1={at(interval.lower)} x2={at(interval.lower)} y1="25%" y2="75%" stroke="currentColor" strokeWidth="2" />
          <line x1={at(interval.upper)} x2={at(interval.upper)} y1="25%" y2="75%" stroke="currentColor" strokeWidth="2" />
        </>
      ) : null}
      <circle cx={at(value)} cy="50%" r="3" fill="currentColor" />
    </svg>
  );
}

export function ModelLeaderboard({
  label,
  entries,
  metrics,
  plotMetricId,
  className,
  sort,
  onSortChange,
}: ModelLeaderboardProps): React.JSX.Element {
  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const captionId = `${id}-caption`;
  const labelledRef = useRef<HTMLElement | null>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    const shown = labelledRef.current?.getAttribute("aria-labelledby");
    if (shown && shown !== headingId && shown !== captionId) setIdsDiffer(true);
  }, [headingId, captionId]);

  const rootClass = cn("@container rounded-xl border bg-card text-card-foreground", className);
  const heading = (
    <h2 id={headingId} className="text-base font-semibold">
      {label}
    </h2>
  );

  const errors = validateLeaderboard({ entries, metrics, plotMetricId, sort });
  if (errors.length > 0) {
    return (
      <section ref={labelledRef} data-slot="model-leaderboard" aria-labelledby={headingId} className={rootClass}>
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <div role="alert" className="space-y-1 text-sm text-destructive">
            {errors.map((error, index) => (
              <p key={index}>{describeLeaderboardError(error)}</p>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (entries.length === 0) {
    return (
      <section ref={labelledRef} data-slot="model-leaderboard" aria-labelledby={headingId} className={rootClass}>
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <p className="text-sm text-muted-foreground">No models to show yet.</p>
        </div>
      </section>
    );
  }

  const sorted = sortLeaderboardEntries(entries, sort ?? null);
  const sortWired = onSortChange !== undefined;
  const showChange = entries.some((entry) => entry.previousRank !== undefined);
  const summary = summarizeSampleCounts(entries);
  const rankCounts = new Map<number, number>();
  for (const { rank } of entries) rankCounts.set(rank, (rankCounts.get(rank) ?? 0) + 1);
  const plotMetric = plotMetricId === undefined ? undefined : metrics.find((m) => m.id === plotMetricId);
  const domain = plotMetricId === undefined ? null : getPlotDomain(entries, plotMetricId);

  // none, best first, the other order, none.
  function nextSort(metric: LeaderboardMetric): LeaderboardSort | null {
    const best = metric.direction === "higher-is-better" ? "descending" : "ascending";
    const other = best === "descending" ? "ascending" : "descending";
    if (!sort || sort.metricId !== metric.id) return { metricId: metric.id, order: best };
    if (sort.order === best) return { metricId: metric.id, order: other };
    return null;
  }

  return (
    <section data-slot="model-leaderboard" className={rootClass}>
      {summary.differ || summary.unknown > 0 ? (
        <div className="space-y-1 px-4 pt-4 text-sm text-muted-foreground @min-[32rem]:px-6">
          {summary.differ ? (
            <p>{`Sample counts differ, from ${summary.min} to ${summary.max} per model.`}</p>
          ) : null}
          {summary.unknown > 0 ? (
            <p>{`${summary.unknown} ${summary.unknown === 1 ? "model has" : "models have"} no sample count.`}</p>
          ) : null}
        </div>
      ) : null}
      <div
        ref={(element) => {
          labelledRef.current = element;
        }}
        className={cn("overflow-x-auto", focusRing)}
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
      >
        <table className="w-full border-collapse text-sm">
          <caption
            id={captionId}
            className="px-4 py-3 text-left text-base font-semibold @min-[32rem]:px-6"
          >
            {label}
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                aria-sort={sortWired ? (sort ? "none" : "ascending") : undefined}
                className={headerClass}
              >
                {sortWired ? (
                  <button
                    type="button"
                    onClick={() => onSortChange(null)}
                    onFocus={scrollIntoRegion}
                    className={sortButtonClass}
                  >
                    Rank
                  </button>
                ) : (
                  "Rank"
                )}
              </th>
              <th scope="col" className={headerClass}>
                Model
              </th>
              {showChange ? (
                <th scope="col" className={headerClass}>
                  Change
                </th>
              ) : null}
              {metrics.map((metric) => {
                const active = sort && sort.metricId === metric.id ? sort.order : null;
                return (
                  <th
                    key={metric.id}
                    scope="col"
                    aria-sort={sortWired ? (active ?? "none") : undefined}
                    className={headerClass}
                  >
                    {sortWired ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(nextSort(metric))}
                        onFocus={scrollIntoRegion}
                        className={sortButtonClass}
                      >
                        {metric.label}
                        <span aria-hidden="true">
                          {active === "ascending" ? " ▲" : active === "descending" ? " ▼" : ""}
                        </span>
                      </button>
                    ) : (
                      metric.label
                    )}
                  </th>
                );
              })}
              <th scope="col" className={headerClass}>
                Samples
              </th>
              {plotMetric ? (
                <th scope="col" className={cn(headerClass, "min-w-32")}>
                  {`${plotMetric.label} interval`}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((entry) => {
              const change = getRankChange(entry);
              return (
                <tr key={entry.id} className="border-t">
                  <td className="px-3 py-2 align-top tabular-nums">
                    {entry.rank}
                    {(rankCounts.get(entry.rank) ?? 0) > 1 ? ", tied" : ""}
                  </td>
                  <th scope="row" className="px-3 py-2 text-left align-top font-medium">
                    {entry.label}
                  </th>
                  {showChange ? (
                    <td className="px-3 py-2 align-top">
                      {change.kind === "up" ? (
                        <>
                          <span aria-hidden="true">↑</span>
                          {` Up ${change.by}`}
                        </>
                      ) : change.kind === "down" ? (
                        <>
                          <span aria-hidden="true">↓</span>
                          {` Down ${change.by}`}
                        </>
                      ) : change.kind === "same" ? (
                        "No change"
                      ) : change.kind === "new" ? (
                        "New"
                      ) : (
                        "Not known"
                      )}
                    </td>
                  ) : null}
                  {metrics.map((metric) => {
                    const metricValue = getEntryMetric(entry, metric.id);
                    const value = metricValue?.value ?? null;
                    const interval = metricValue?.interval ?? null;
                    return (
                      <td key={metric.id} className="px-3 py-2 align-top tabular-nums">
                        {value === null ? (
                          "No result"
                        ) : (
                          <>
                            <span className="block">{metric.format(value)}</span>
                            {interval ? (
                              <span className="block text-xs">
                                {`(${metric.format(interval.lower)} to ${metric.format(interval.upper)})`}
                              </span>
                            ) : (
                              <span className="block text-xs text-muted-foreground">No interval</span>
                            )}
                          </>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 align-top tabular-nums">
                    {entry.sampleCount === null ? "No count" : entry.sampleCount}
                  </td>
                  {plotMetric ? (
                    <td className="px-3 py-2 align-middle">
                      <PlotCell entry={entry} metricId={plotMetric.id} domain={domain} />
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
