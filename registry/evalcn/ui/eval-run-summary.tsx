"use client";

/**
 * Eval Run Summary, from evalcn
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

import { ScoreDelta, formatShare } from "./score-delta";
import {
  buildEvalRunSummary,
  describeEvalRunError,
  type ErroredCasePolicy,
  type EvalRun,
  type EvalRunCounts,
  type EvalRunMetric,
  type MetricNotComparedReason,
  type PairedMetric,
} from "./eval-run-summary-state";

export * from "./eval-run-summary-state";

export interface EvalRunSummaryProps {
  label: string;
  run: EvalRun;
  baseline?: EvalRun | null | undefined;
  /** How errored cases enter the pass rate. Required, and stated in words under it. */
  erroredCases: ErroredCasePolicy;
  /** In the pass rate's own units (a fraction). Default 0. */
  passRateTolerance?: number | undefined;
  className?: string | undefined;
}

const WRAP = "[overflow-wrap:anywhere]";
const nf = new Intl.NumberFormat("en-US");

function formatMetricValue(metric: EvalRunMetric, value: number | null): string {
  if (value === null) return "No result";
  return metric.kind === "share"
    ? metric.format
      ? metric.format(value)
      : formatShare(value, metric.precision)
    : metric.format(value);
}

function describeReason(reason: MetricNotComparedReason, metric: EvalRunMetric): string {
  switch (reason.type) {
    case "different-datasets":
      return "Not compared: the runs used different datasets.";
    case "different-units":
      return `Not compared: this run measures ${metric.label} in ${reason.run}, the baseline in ${reason.baseline}.`;
    case "different-methods":
      return "Not compared: this run uses a different method.";
  }
}

function NotComparedTile({
  label,
  valueText,
  reasons,
  className,
}: {
  label: string;
  valueText: string;
  reasons: readonly string[];
  className?: string | undefined;
}): React.JSX.Element {
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn("@container h-full space-y-1 rounded-xl border bg-card p-4 text-card-foreground", WRAP, className)}
    >
      <h3 id={labelId} className="text-sm font-medium text-muted-foreground">
        {label}
      </h3>
      <p className="text-2xl font-semibold tabular-nums @xs:text-3xl">{valueText}</p>
      {reasons.map((reason) => (
        <p key={reason} className="text-sm text-muted-foreground">
          {reason}
        </p>
      ))}
    </div>
  );
}

function MetricTile({ paired }: { paired: PairedMetric }): React.JSX.Element {
  const { metric } = paired;
  if (paired.status === "not-compared") {
    return (
      <NotComparedTile
        label={metric.label}
        valueText={formatMetricValue(metric, metric.value)}
        reasons={paired.reasons.map((r) => describeReason(r, metric))}
      />
    );
  }
  const baseline = paired.status === "compare" ? paired.baselineValue : null;
  const common = {
    label: metric.label,
    value: metric.value,
    baseline,
    direction: metric.direction,
    tolerance: metric.tolerance,
    layout: "tile" as const,
    className: WRAP,
  };
  return metric.kind === "share" ? (
    <ScoreDelta {...common} kind="share" precision={metric.precision} format={metric.format} />
  ) : (
    <ScoreDelta {...common} kind="number" format={metric.format} />
  );
}

const SEGMENTS: ReadonlyArray<{ field: keyof EvalRunCounts; label: string; className: string; style?: React.CSSProperties | undefined }> = [
  { field: "passed", label: "Passed", className: "bg-primary" },
  {
    field: "failed",
    label: "Failed",
    className: "",
    style: { backgroundImage: "repeating-linear-gradient(45deg, var(--foreground) 0 2px, transparent 2px 6px)" },
  },
  {
    field: "errored",
    label: "Errored",
    className: "",
    style: { backgroundImage: "radial-gradient(var(--foreground) 1px, transparent 1.5px)", backgroundSize: "5px 5px" },
  },
  { field: "skipped", label: "Skipped", className: "bg-muted-foreground/40" },
];

function CountsBar({ counts, cases }: { counts: EvalRunCounts; cases: number }): React.JSX.Element {
  return (
    <div aria-hidden="true" className="flex h-3 w-full overflow-hidden rounded-full border border-input bg-card">
      {SEGMENTS.map((s) =>
        counts[s.field] === 0 ? null : (
          <div
            key={s.field}
            className={s.className}
            style={{ width: `${(counts[s.field] / cases) * 100}%`, ...s.style }}
          />
        ),
      )}
    </div>
  );
}

export function EvalRunSummary(props: EvalRunSummaryProps): React.JSX.Element {
  const { label, run, erroredCases, passRateTolerance, className } = props;
  const baseline = props.baseline ?? null;
  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const labelledRef = useRef<HTMLElement | null>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    const labelled = labelledRef.current;
    if (labelled && labelled.getAttribute("aria-labelledby") !== headingId) {
      setIdsDiffer(true);
    }
  }, [headingId]);

  const model = buildEvalRunSummary({ run, baseline, erroredCases, passRateTolerance });

  if (model.status === "invalid") {
    const named = (v: unknown, fallback: string): string => (typeof v === "string" && v.trim() !== "" ? v : fallback);
    const names = { run: named(run.label, "the run"), baseline: named(baseline?.label, "the baseline") };
    const metricLabel = (side: "run" | "baseline", id: string): string | undefined => {
      const list: unknown = (side === "run" ? run : baseline)?.metrics;
      if (!Array.isArray(list)) return undefined;
      const found = (list as readonly EvalRunMetric[]).find((m) => m?.id === id);
      return typeof found?.label === "string" ? found.label : undefined;
    };
    return (
      <div role="alert" className={cn("@container space-y-1 rounded-xl border border-destructive bg-card p-4 text-sm text-destructive", WRAP, className)}>
        {model.errors.map((error, i) => (
          <p key={i}>{describeEvalRunError(error, names, metricLabel)}</p>
        ))}
      </div>
    );
  }

  const { dataset } = model;
  const runCounts = run.counts;
  const passRate = model.run?.passRate ?? null;
  const skipped = runCounts?.skipped ?? 0;
  const formula = [
    erroredCases === "count-as-failed" ? "Errored cases count as failed." : "Errored cases are left out.",
    skipped > 0 ? `${nf.format(skipped)} skipped ${skipped === 1 ? "case is" : "cases are"} not counted.` : null,
  ]
    .filter((s) => s !== null)
    .join(" ");

  return (
    <section ref={labelledRef} aria-labelledby={headingId} className={cn("@container space-y-4 text-card-foreground", WRAP, className)}>
      <header className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold">
          {label}
        </h2>
        <p className="text-sm text-muted-foreground">
          {baseline === null ? run.label : `${run.label} against ${baseline.label}`}
        </p>
      </header>

      {runCounts === null || model.run === null ? (
        <p className="text-sm text-muted-foreground">No case counts</p>
      ) : (
        <div className="space-y-2">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm @md:grid-cols-5">
            <div className="col-span-2 @md:col-span-1">
              <dt className="text-muted-foreground">Cases</dt>
              <dd className="font-medium tabular-nums">{nf.format(model.run.cases)}</dd>
            </div>
            {SEGMENTS.map((segment) => (
              <div key={segment.field}>
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className={cn("inline-block size-3 shrink-0 rounded-sm border border-input", segment.className)}
                    style={segment.style}
                  />
                  {segment.label}
                </dt>
                <dd className="font-medium tabular-nums">{nf.format(runCounts[segment.field])}</dd>
              </div>
            ))}
          </dl>
          {model.run.cases === 0 ? (
            <p className="text-sm text-muted-foreground">No cases ran</p>
          ) : (
            <CountsBar counts={runCounts} cases={model.run.cases} />
          )}
        </div>
      )}

      <div className="space-y-1">
        {baseline === null ? (
          <p className="text-sm text-muted-foreground">No baseline run to compare with.</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {dataset.status === "same"
              ? `Same dataset: ${dataset.datasetId}.`
              : dataset.status === "different"
                ? `Different datasets: this run used ${dataset.run}, the baseline ${dataset.baseline}.`
                : "Dataset match not confirmed."}
          </p>
        )}
        {baseline !== null && model.differentCases !== null ? (
          <p className="text-sm text-foreground">
            {`${run.label} has ${nf.format(model.differentCases.run)} cases and ${baseline.label} has ${nf.format(model.differentCases.baseline)}, so the figures cover different cases.`}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-x-3 gap-y-1 @sm:grid-cols-2 @2xl:grid-cols-3">
        {dataset.status === "different" ? (
          <NotComparedTile
            label="Pass rate"
            valueText={passRate === null ? "No result" : formatShare(passRate)}
            reasons={["Not compared: the runs used different datasets."]}
            className="h-auto"
          />
        ) : (
          <ScoreDelta
            layout="tile"
            label="Pass rate"
            kind="share"
            direction="higher-is-better"
            value={passRate}
            baseline={model.baseline?.passRate ?? null}
            tolerance={passRateTolerance}
            className={cn(WRAP, "h-auto")}
          />
        )}
        <p className="px-4 text-sm text-muted-foreground @sm:self-center @sm:px-0 @2xl:col-span-2">{formula}</p>
      </div>

      {model.paired.length > 0 ? (
        <ul role="list" className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-3">
          {model.paired.map((paired) => (
            <li key={paired.metric.id} className="min-w-0">
              <MetricTile paired={paired} />
            </li>
          ))}
        </ul>
      ) : null}

      {model.onlyInBaseline.length > 0 ? (
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Only in baseline</h3>
          <ul role="list" className="space-y-1 text-sm text-muted-foreground">
            {model.onlyInBaseline.map((metric) => (
              <li key={metric.id}>{`${metric.label}: ${formatMetricValue(metric, metric.value)}`}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
