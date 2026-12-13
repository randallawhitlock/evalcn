import Link from "next/link";

import { frameClass } from "./frame";

const bandLinkClass =
  "font-semibold text-[var(--band-ink)] underline underline-offset-[0.2em] hover:decoration-2";

const panelClass =
  "min-w-0 rounded-2xl border border-[var(--band-rule)] bg-[var(--band-panel)] px-4 pt-4 pb-3 @3xl/page:px-6 @3xl/page:pt-5";

const captionClass =
  "flex flex-wrap justify-between gap-x-4 text-[0.9375rem] font-bold text-[var(--band-ink-2)]";

const headClass =
  "border-b border-[var(--band-rule)] px-1.5 py-2 text-left text-[0.8125rem] font-bold text-[var(--band-ink-2)]";

const cellClass = "border-b border-[var(--band-rule)] px-1.5 py-2.5";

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
      <span className="text-sm text-[var(--band-ink-2)]">
        <span className="text-[var(--band-ink)]">{twoPlaces(winRate)}</span>, no
        interval given
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="w-9 shrink-0 text-sm">{twoPlaces(winRate)}</span>
      <span aria-hidden="true" className="relative block h-5 min-w-12 flex-1">
        <span className="absolute inset-x-0 top-[9px] h-0.5 bg-[var(--band-rule)]" />
        <span
          className="absolute top-1 h-3 border-x-2 border-[var(--band-ink-2)] after:absolute after:inset-x-0 after:top-[4px] after:h-0.5 after:bg-[var(--band-ink-2)]"
          style={{
            left: percent(interval.low),
            width: percent(interval.high - interval.low),
          }}
        />
        <span
          className="absolute top-[3px] -ml-[7px] size-3.5 rounded-full border-2 border-[var(--band-panel)] bg-[var(--band-point)]"
          style={{ left: percent(winRate) }}
        />
      </span>
      <span className="text-xs whitespace-nowrap text-[var(--band-ink-2)]">
        <span className="sr-only">, 95% interval </span>(
        {twoPlaces(interval.low)} to {twoPlaces(interval.high)})
      </span>
    </span>
  );
}

type Cell =
  | { value: string; heat: 1 | 2 | 3 | 4 | 5; note?: string }
  | { value: null };

const heatClass = {
  1: "bg-[var(--heat-1)]",
  2: "bg-[var(--heat-2)]",
  3: "bg-[var(--heat-3)]",
  4: "bg-[var(--heat-4)] text-[var(--heat-ink-dark)]",
  5: "bg-[var(--heat-5)] text-[var(--heat-ink-dark)]",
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
 * Measure: a band that stays dark in both themes, with two static figures,
 * a leaderboard and an eval matrix, drawn as native tables.
 */
export function MeasureBand() {
  return (
    <section
      aria-labelledby="measure-heading"
      className="band py-16 @3xl/page:py-20"
    >
      <div className={frameClass}>
        <div className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_24rem] @5xl/page:items-end @5xl/page:gap-12">
          <h2
            id="measure-heading"
            className="display-face text-[2.25rem] leading-[0.98] text-balance @3xl/page:text-[3.5rem]"
          >
            Show every score, and how sure it is.
          </h2>
          <p className="text-lg leading-relaxed text-[var(--band-ink-2)]">
            Missing results say so, intervals are drawn, and every row shows its
            sample count. Built with{" "}
            <Link href="/docs/model-leaderboard" className={bandLinkClass}>
              Model Leaderboard
            </Link>{" "}
            and{" "}
            <Link href="/docs/eval-matrix" className={bandLinkClass}>
              Eval Matrix
            </Link>
            .
          </p>
        </div>

        <div className="mt-10 grid gap-5 tabular-nums @5xl/page:grid-cols-[1.08fr_1fr]">
          <figure aria-labelledby="leaderboard-caption" className={panelClass}>
            <figcaption id="leaderboard-caption" className={captionClass}>
              <span>Model Leaderboard</span>
              <span className="font-normal">Synthetic data</span>
            </figcaption>
            <table className="mt-2 w-full border-collapse">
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
                  <th scope="col" className={`${headClass} w-[38%]`}>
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
                    <td className={`${cellClass} display-face text-lg`}>
                      {row.rank}
                    </td>
                    <th
                      scope="row"
                      className={`${cellClass} text-left font-normal`}
                    >
                      {row.model}
                      {row.tied && " "}
                      {row.tied && (
                        <span className="ml-1 text-xs text-[var(--band-ink-2)]">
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
                      className={`${cellClass} text-sm ${row.fewer ? "font-bold" : "text-[var(--band-ink-2)]"}`}
                    >
                      {row.samples}
                      {row.fewer && " (fewer)"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[0.8125rem] text-[var(--band-ink-2)]">
              Ranks come from you. Ties share a rank: 1, 2, 2, 4. These
              synthetic intervals use a normal approximation.
            </p>
          </figure>

          <figure aria-labelledby="matrix-caption" className={panelClass}>
            <figcaption id="matrix-caption" className={captionClass}>
              <span>Eval Matrix</span>
              <span className="font-normal">Synthetic data</span>
            </figcaption>
            <table className="mt-2 w-full border-collapse">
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
                      className={`${cellClass} text-left font-normal`}
                    >
                      {row.model}
                    </th>
                    {row.cells.map((cell, index) =>
                      cell.value === null ? (
                        <td
                          key={index}
                          className={`${cellClass} text-[var(--band-ink-2)] italic`}
                        >
                          No result
                        </td>
                      ) : (
                        <td
                          key={index}
                          className={`${cellClass} border-l-2 border-l-[var(--band-panel)] font-bold ${heatClass[cell.heat]}`}
                        >
                          {cell.value}
                          {cell.note && (
                            <span className="block text-xs font-normal">
                              {cell.note}
                            </span>
                          )}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[0.8125rem] text-[var(--band-ink-2)]">
              Higher accuracy is better; lower latency and refusal rate are
              better. Brighter cells are better in their column, and thresholds
              are written in the cell.
            </p>
          </figure>
        </div>
      </div>
    </section>
  );
}
