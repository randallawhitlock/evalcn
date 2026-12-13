import Link from "next/link";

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

const headClass =
  "border-b px-2 py-2 text-left text-xs font-semibold text-muted-foreground";

const cellClass = "border-b px-2 py-2.5 text-sm";

const noteClass =
  "border-t bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground @3xl/page:px-5";

type Interval = { low: number; high: number } | null;

const leaderboard: ReadonlyArray<{
  rank: number;
  model: string;
  tied: boolean;
  winRate: number;
  interval: Interval;
  samples: string;
  fewer: boolean;
}> = [
  {
    rank: 1,
    model: "Model A",
    tied: false,
    winRate: 0.69,
    interval: { low: 0.58, high: 0.8 },
    samples: "70",
    fewer: false,
  },
  {
    rank: 2,
    model: "Model B",
    tied: true,
    winRate: 0.6,
    interval: { low: 0.49, high: 0.71 },
    samples: "70",
    fewer: false,
  },
  {
    rank: 2,
    model: "Model C",
    tied: true,
    winRate: 0.6,
    interval: { low: 0.4, high: 0.8 },
    samples: "24",
    fewer: true,
  },
  {
    rank: 4,
    model: "Model D",
    tied: false,
    winRate: 0.52,
    interval: null,
    samples: "70",
    fewer: false,
  },
];

const twoPlaces = (value: number) => value.toFixed(2);
const percent = (value: number) => `${value * 100}%`;

/**
 * A win rate as text, with its interval drawn on a 0 to 1 axis and said in
 * text for screen readers. The intervals match the sample counts: about
 * 1.96 * sqrt(p(1 - p) / n) either side.
 */
function IntervalPlot({
  winRate,
  interval,
}: {
  winRate: number;
  interval: Interval;
}) {
  if (!interval) {
    return (
      <span className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          {twoPlaces(winRate)}
        </span>
        , no interval given
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="w-8 shrink-0 font-medium">{twoPlaces(winRate)}</span>
      <span aria-hidden="true" className="relative block h-5 min-w-14 flex-1">
        <span className="absolute inset-x-0 top-[9px] h-0.5 bg-border" />
        <span
          className="absolute top-1 h-3 border-x-2 border-muted-foreground after:absolute after:inset-x-0 after:top-[4px] after:h-0.5 after:bg-muted-foreground"
          style={{
            left: percent(interval.low),
            width: percent(interval.high - interval.low),
          }}
        />
        <span
          className="absolute top-[3px] -ml-[7px] size-3.5 rounded-full border-2 border-card bg-primary"
          style={{ left: percent(winRate) }}
        />
      </span>
      <span className="text-xs whitespace-nowrap text-muted-foreground">
        <span className="sr-only">, 95% interval </span>(
        {twoPlaces(interval.low)} to {twoPlaces(interval.high)})
      </span>
    </span>
  );
}

type Cell =
  | { value: string; heat: 1 | 2 | 3 | 4 | 5; note?: string }
  | { value: null };

// One blue scale in both themes: the stronger the step, the better the
// value in its column. Each step names its own text color.
const heatClass = {
  1: "bg-[var(--heat-1)] text-[var(--heat-1-ink)]",
  2: "bg-[var(--heat-2)] text-[var(--heat-2-ink)]",
  3: "bg-[var(--heat-3)] text-[var(--heat-3-ink)]",
  4: "bg-[var(--heat-4)] text-[var(--heat-4-ink)]",
  5: "bg-[var(--heat-5)] text-[var(--heat-5-ink)]",
} as const;

const matrix: ReadonlyArray<{
  model: string;
  cells: readonly [Cell, Cell, Cell];
}> = [
  {
    model: "Model A",
    cells: [
      { value: "0.91", heat: 5 },
      { value: "640 ms", heat: 4 },
      { value: "3.0%", heat: 5 },
    ],
  },
  {
    model: "Model B",
    cells: [
      { value: "0.84", heat: 4 },
      { value: "520 ms", heat: 5 },
      { value: "5.0%", heat: 3 },
    ],
  },
  {
    model: "Model C",
    cells: [
      { value: "0.76", heat: 2, note: "Below target" },
      { value: "910 ms", heat: 1, note: "Too slow" },
      { value: null },
    ],
  },
  {
    model: "Model D",
    cells: [
      { value: "0.69", heat: 1, note: "Below target" },
      { value: null },
      { value: "8.0%", heat: 2 },
    ],
  },
];

/**
 * Measure: two static figures, a leaderboard and an eval matrix, drawn as
 * native tables side by side on wide screens.
 */
export function MeasureSection() {
  return (
    <section aria-labelledby="measure-heading" className={frameClass}>
      <div className={sectionWrapClass}>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="max-w-[42rem]">
            <p className={sectionEyebrowClass}>02 / Measure</p>
            <h2 id="measure-heading" className={sectionTitleClass}>
              Show every score, and how sure it is.
            </h2>
            <p className={sectionLedeClass}>
              Missing results say so, intervals are drawn, and every row shows
              its sample count.
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Built with{" "}
            <Link href="/docs/model-leaderboard" className={inlineLinkClass}>
              Model Leaderboard
            </Link>{" "}
            and{" "}
            <Link href="/docs/eval-matrix" className={inlineLinkClass}>
              Eval Matrix
            </Link>
            .
          </p>
        </div>

        <div className="mt-8 grid min-w-0 gap-6 tabular-nums @5xl/page:grid-cols-2">
          <figure
            aria-labelledby="leaderboard-caption"
            className={`${figureClass} flex flex-col`}
          >
            <figcaption id="leaderboard-caption" className={figureHeadClass}>
              <span className="font-semibold">Model Leaderboard</span>
              <span className="text-muted-foreground">Synthetic data</span>
            </figcaption>
            <div
              role="region"
              aria-label="Synthetic Model Leaderboard table"
              tabIndex={0}
              className="flex-1 overflow-x-auto px-2 pt-2 @3xl/page:px-4"
            >
              <table className="w-full min-w-[26rem] border-collapse">
                <caption className="sr-only">
                  Synthetic leaderboard: win rate with 95% intervals and sample
                  counts
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={`${headClass} w-12`}>
                      Rank
                    </th>
                    <th scope="col" className={headClass}>
                      Model
                    </th>
                    <th scope="col" className={`${headClass} w-[50%]`}>
                      Win rate, 95% interval
                    </th>
                    <th scope="col" className={headClass}>
                      Samples
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row) => (
                    <tr key={row.model} className="last:[&>*]:border-b-0">
                      <td className={`${cellClass} display-face text-base`}>
                        {row.rank}
                      </td>
                      <th
                        scope="row"
                        className={`${cellClass} text-left font-medium whitespace-nowrap`}
                      >
                        {row.model}
                        {row.tied && " "}
                        {row.tied && (
                          <span className="ml-1 text-xs font-normal text-muted-foreground">
                            tied
                          </span>
                        )}
                      </th>
                      <td className={cellClass}>
                        <IntervalPlot
                          winRate={row.winRate}
                          interval={row.interval}
                        />
                      </td>
                      <td
                        className={`${cellClass} whitespace-nowrap ${row.fewer ? "font-semibold" : "text-muted-foreground"}`}
                      >
                        {row.samples}
                        {row.fewer && " (fewer)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={noteClass}>
              Ranks come from you. Ties share a rank: 1, 2, 2, 4. These
              synthetic intervals use a normal approximation.
            </p>
          </figure>

          <figure
            aria-labelledby="matrix-caption"
            className={`${figureClass} flex flex-col`}
          >
            <figcaption id="matrix-caption" className={figureHeadClass}>
              <span className="font-semibold">Eval Matrix</span>
              <span className="text-muted-foreground">Synthetic data</span>
            </figcaption>
            <div
              role="region"
              aria-label="Synthetic Eval Matrix table"
              tabIndex={0}
              className="flex-1 overflow-x-auto px-2 pt-2 @3xl/page:px-4"
            >
              <table className="w-full min-w-[24rem] border-collapse">
                <caption className="sr-only">
                  Synthetic eval matrix: accuracy, latency and refusal rate by
                  model
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={headClass}>
                      Model
                    </th>
                    <th scope="col" className={headClass}>
                      Accuracy
                    </th>
                    <th scope="col" className={headClass}>
                      Latency
                    </th>
                    <th scope="col" className={headClass}>
                      Refusals
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {matrix.map((row) => (
                    <tr key={row.model} className="last:[&>*]:border-b-0">
                      <th
                        scope="row"
                        className={`${cellClass} text-left font-medium whitespace-nowrap`}
                      >
                        {row.model}
                      </th>
                      {row.cells.map((cell, index) =>
                        cell.value === null ? (
                          <td
                            key={index}
                            className={`${cellClass} text-muted-foreground italic`}
                          >
                            No result
                          </td>
                        ) : (
                          <td
                            key={index}
                            className={`${cellClass} border-l-2 border-l-card font-semibold ${heatClass[cell.heat]}`}
                          >
                            {cell.value}
                            {cell.note && (
                              <span className="block text-xs font-normal">
                                {cell.note}
                              </span>
                            )}
                          </td>
                        )
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={noteClass}>
              Higher accuracy is better; lower latency and refusal rate are
              better. A stronger blue is better in its column, and thresholds
              are written in the cell.
            </p>
          </figure>
        </div>
      </div>
    </section>
  );
}
