import { describe, expect, it } from "vitest";

import {
  describeLeaderboardError,
  getEntryMetric,
  getPlotDomain,
  getRankChange,
  isTied,
  sortLeaderboardEntries,
  summarizeSampleCounts,
  validateLeaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardMetricValue,
} from "@/registry/evalcn/ui/model-leaderboard-state";

const metrics: readonly LeaderboardMetric[] = [
  { id: "score", label: "Score", direction: "higher-is-better", format: (v) => String(v) },
  { id: "latency", label: "Latency", direction: "lower-is-better", format: (v) => `${v} ms` },
];

const mv = (value: number | null, interval: { lower: number; upper: number } | null = null): LeaderboardMetricValue => ({
  value,
  interval,
});

const entry = (id: string, rank: number, extra: Partial<LeaderboardEntry> = {}): LeaderboardEntry => ({
  id,
  label: `Model ${id}`,
  rank,
  sampleCount: 100,
  metrics: {},
  ...extra,
});

const entriesWithRanks = (ranks: readonly number[]): LeaderboardEntry[] =>
  ranks.map((rank, i) => entry(`e${i + 1}`, rank));

const entriesWithCounts = (counts: readonly (number | null)[]): LeaderboardEntry[] =>
  counts.map((sampleCount, i) => entry(`e${i + 1}`, i + 1, { sampleCount }));

describe("validateLeaderboard ranks", () => {
  it.each([[[1, 2, 3]], [[1, 1, 3]], [[1, 2, 2, 4]], [[1, 1, 1, 4]]])("accepts %j", (ranks) => {
    expect(validateLeaderboard({ entries: entriesWithRanks(ranks), metrics })).toEqual([]);
  });

  it("rejects a gap after a tie and names the entry", () => {
    expect(validateLeaderboard({ entries: entriesWithRanks([1, 2, 2, 3]), metrics })).toEqual([
      { type: "invalid-rank", entryId: "e4", expected: [2, 4] },
    ]);
  });

  it("rejects a 0-based first rank, a non-integer and out-of-order ranks", () => {
    expect(validateLeaderboard({ entries: entriesWithRanks([0, 1]), metrics })[0]).toEqual({
      type: "invalid-rank",
      entryId: "e1",
      expected: [1],
    });
    expect(validateLeaderboard({ entries: entriesWithRanks([1, 2.5]), metrics })).toEqual([
      { type: "invalid-rank", entryId: "e2", expected: [1, 2] },
    ]);
    expect(validateLeaderboard({ entries: entriesWithRanks([2, 1]), metrics })).toEqual([
      { type: "invalid-rank", entryId: "e1", expected: [1] },
    ]);
    expect(validateLeaderboard({ entries: entriesWithRanks([1, 3, 2]), metrics })).toEqual([
      { type: "invalid-rank", entryId: "e2", expected: [1, 2] },
    ]);
  });

  it("rejects non-finite ranks", () => {
    expect(validateLeaderboard({ entries: entriesWithRanks([1, Number.NaN]), metrics })).toEqual([
      { type: "invalid-rank", entryId: "e2", expected: [1, 2] },
    ]);
  });
});

describe("validateLeaderboard ids", () => {
  it("rejects empty and duplicate entry and metric ids in order", () => {
    const entries = [entry("", 1), entry("a", 2), entry("a", 3)];
    const dupMetrics = [metrics[0], { ...metrics[1], id: "score" }, { ...metrics[1], id: "" }];
    expect(validateLeaderboard({ entries, metrics: dupMetrics })).toEqual([
      { type: "invalid-entry-id", index: 0 },
      { type: "duplicate-entry-id", entryId: "a" },
      { type: "duplicate-metric-id", metricId: "score" },
      { type: "invalid-metric-id", index: 2 },
    ]);
  });
});

it("rejects whitespace-only entry and metric ids", () => {
  expect(
    validateLeaderboard({
      entries: [entry("  ", 1), entry("a", 2)],
      metrics: [metrics[0], { ...metrics[1], id: " \t" }],
    }),
  ).toEqual([
    { type: "invalid-entry-id", index: 0 },
    { type: "invalid-metric-id", index: 1 },
  ]);
});

it("rejects bad intervals, intervals without values, non-finite values and unknown metrics", () => {
  const entries = [
    entry("a", 1, {
      metrics: {
        score: mv(Number.NaN),
        latency: mv(5, { lower: 9, upper: 3 }),
        ghost: mv(1),
      },
    }),
    entry("b", 2, {
      metrics: {
        score: mv(null, { lower: 1, upper: 2 }),
        latency: mv(5, { lower: 1, upper: Number.POSITIVE_INFINITY }),
      },
    }),
    entry("c", 3, { metrics: { score: mv(4, { lower: 4, upper: 4 }), latency: undefined } }),
  ];
  expect(validateLeaderboard({ entries, metrics })).toEqual([
    { type: "non-finite-value", entryId: "a", metricId: "score" },
    { type: "invalid-interval", entryId: "a", metricId: "latency" },
    { type: "unknown-metric", entryId: "a", metricId: "ghost" },
    { type: "interval-without-value", entryId: "b", metricId: "score" },
    { type: "invalid-interval", entryId: "b", metricId: "latency" },
  ]);
});

it("rejects invalid sample counts and previous ranks, and accepts null for both", () => {
  const bad = [
    entry("a", 1, { sampleCount: -1, previousRank: 0 }),
    entry("b", 2, { sampleCount: 1.5, previousRank: 1.5 }),
    entry("c", 3, { sampleCount: Number.NaN, previousRank: Number.NaN }),
  ];
  expect(validateLeaderboard({ entries: bad, metrics })).toEqual([
    { type: "invalid-previous-rank", entryId: "a" },
    { type: "invalid-sample-count", entryId: "a" },
    { type: "invalid-previous-rank", entryId: "b" },
    { type: "invalid-sample-count", entryId: "b" },
    { type: "invalid-previous-rank", entryId: "c" },
    { type: "invalid-sample-count", entryId: "c" },
  ]);
  const ok = [entry("a", 1, { sampleCount: null, previousRank: null }), entry("b", 2, { sampleCount: 0, previousRank: 3 })];
  expect(validateLeaderboard({ entries: ok, metrics })).toEqual([]);
});

it("rejects a plot or sort metric that isn't listed", () => {
  const entries = entriesWithRanks([1]);
  expect(
    validateLeaderboard({
      entries,
      metrics,
      plotMetricId: "nope",
      sort: { metricId: "nada", order: "ascending" },
    }),
  ).toEqual([
    { type: "unknown-plot-metric", metricId: "nope" },
    { type: "unknown-sort-metric", metricId: "nada" },
  ]);
  expect(
    validateLeaderboard({ entries, metrics, plotMetricId: "score", sort: { metricId: "latency", order: "descending" } }),
  ).toEqual([]);
  expect(validateLeaderboard({ entries, metrics, sort: null })).toEqual([]);
});

it("describes errors in words", () => {
  expect(describeLeaderboardError({ type: "invalid-rank", entryId: "e4", expected: [2, 4] })).toBe(
    'The rank of "e4" should be 2 or 4, using competition ranking (1, 2, 2, 4).',
  );
  expect(describeLeaderboardError({ type: "invalid-entry-id", index: 0 })).toBe("Entry 1 has no id.");
  expect(describeLeaderboardError({ type: "duplicate-entry-id", entryId: "a" })).toBe('Two entries share the id "a".');
  expect(describeLeaderboardError({ type: "invalid-metric-id", index: 1 })).toBe("Metric 2 has no id.");
  expect(describeLeaderboardError({ type: "duplicate-metric-id", metricId: "m" })).toBe('Two metrics share the id "m".');
  expect(describeLeaderboardError({ type: "invalid-previous-rank", entryId: "a" })).toBe(
    'The previous rank of "a" isn\'t a positive whole number.',
  );
  expect(describeLeaderboardError({ type: "invalid-sample-count", entryId: "a" })).toBe(
    'The sample count of "a" isn\'t a whole number of zero or more.',
  );
  expect(describeLeaderboardError({ type: "unknown-metric", entryId: "a", metricId: "m" })).toBe(
    '"a" has a value for a metric that isn\'t listed: "m".',
  );
  expect(describeLeaderboardError({ type: "non-finite-value", entryId: "a", metricId: "m" })).toBe(
    'The value of "m" for "a" isn\'t a finite number.',
  );
  expect(describeLeaderboardError({ type: "invalid-interval", entryId: "a", metricId: "m" })).toBe(
    'The interval of "m" for "a" is reversed or isn\'t finite.',
  );
  expect(describeLeaderboardError({ type: "interval-without-value", entryId: "a", metricId: "m" })).toBe(
    '"a" has an interval for "m" but no value.',
  );
  expect(describeLeaderboardError({ type: "unknown-plot-metric", metricId: "m" })).toBe(
    'The plot uses a metric that isn\'t listed: "m".',
  );
  expect(describeLeaderboardError({ type: "unknown-sort-metric", metricId: "m" })).toBe(
    'The leaderboard is sorted by a metric that isn\'t listed: "m".',
  );
});

it("sorts by a metric with null and absent values last both ways, without changing ranks", () => {
  const entries = [
    entry("a", 1, { metrics: { score: mv(null) } }),
    entry("b", 2, { metrics: { score: mv(5) } }),
    entry("c", 3, { metrics: {} }),
    entry("d", 4, { metrics: { score: mv(9) } }),
    entry("e", 5, { metrics: { score: mv(5) } }),
  ];
  const snapshot = entries.map((e) => `${e.id}:${e.rank}`);
  const ids = (list: readonly LeaderboardEntry[]) => list.map((e) => e.id);

  const asc = sortLeaderboardEntries(entries, { metricId: "score", order: "ascending" });
  expect(ids(asc)).toEqual(["b", "e", "d", "a", "c"]);
  const desc = sortLeaderboardEntries(entries, { metricId: "score", order: "descending" });
  expect(ids(desc)).toEqual(["d", "b", "e", "a", "c"]);
  expect(asc.map((e) => e.rank)).toEqual([2, 5, 4, 1, 3]);

  const none = sortLeaderboardEntries(entries, null);
  expect(ids(none)).toEqual(["a", "b", "c", "d", "e"]);
  expect(none).not.toBe(entries);
  expect(entries.map((e) => `${e.id}:${e.rank}`)).toEqual(snapshot);
});

it("marks ties", () => {
  const entries = entriesWithRanks([1, 2, 2, 4]);
  expect(entries.map((e) => isTied(entries, e))).toEqual([false, true, true, false]);
  expect(isTied([entries[0]], entries[0])).toBe(false);
  // A copy of an entry is still the same entry.
  expect(isTied(entries, { ...entries[0] })).toBe(false);
  expect(isTied(entries, { ...entries[1] })).toBe(true);
});

it("works out rank change", () => {
  const e = entry("x", 1);
  expect(getRankChange({ ...e, rank: 2, previousRank: 5 })).toEqual({ kind: "up", by: 3 });
  expect(getRankChange({ ...e, rank: 4, previousRank: 1 })).toEqual({ kind: "down", by: 3 });
  expect(getRankChange({ ...e, rank: 2, previousRank: 2 })).toEqual({ kind: "same" });
  expect(getRankChange({ ...e, rank: 2, previousRank: null })).toEqual({ kind: "new" });
  expect(getRankChange({ ...e, rank: 2 })).toEqual({ kind: "unknown" });
});

it("summarizes sample counts", () => {
  expect(summarizeSampleCounts(entriesWithCounts([500, 500]))).toEqual({ min: 500, max: 500, differ: false, unknown: 0 });
  expect(summarizeSampleCounts(entriesWithCounts([180, 500, null]))).toEqual({
    min: 180,
    max: 500,
    differ: true,
    unknown: 1,
  });
  expect(summarizeSampleCounts(entriesWithCounts([null]))).toEqual({ min: null, max: null, differ: false, unknown: 1 });
  expect(summarizeSampleCounts([])).toEqual({ min: null, max: null, differ: false, unknown: 0 });
});

it("gets a plot domain from values and bounds, ignoring missing ones", () => {
  const entries = [
    entry("a", 1, { metrics: { score: mv(5, { lower: 3, upper: 8 }) } }),
    entry("b", 2, { metrics: { score: mv(6, null) } }),
    entry("c", 3, { metrics: { score: mv(null) } }),
    entry("d", 4, { metrics: {} }),
    entry("e", 5, { metrics: { score: mv(2, { lower: 1, upper: 2.5 }) } }),
  ];
  expect(getPlotDomain(entries, "score")).toEqual({ min: 1, max: 8 });
  expect(getPlotDomain([entry("x", 1, { metrics: { score: mv(4) } })], "score")).toEqual({ min: 4, max: 4 });
  expect(getPlotDomain(entries, "latency")).toBeNull();
  expect(getPlotDomain([entry("c", 1, { metrics: { score: mv(null) } })], "score")).toBeNull();
});

describe("metric ids that match Object.prototype members", () => {
  const ids = ["toString", "constructor", "__proto__", "hasOwnProperty"] as const;
  const protoMetrics = (id: string): readonly LeaderboardMetric[] => [
    { id, label: "Odd", direction: "higher-is-better", format: (v) => String(v) },
  ];
  // A computed key defines an own property, including "__proto__".
  const withMetric = (id: string, value: LeaderboardMetricValue): LeaderboardEntry["metrics"] =>
    JSON.parse(JSON.stringify({ [id]: value })) as LeaderboardEntry["metrics"];
  const own = (e: string, rank: number, id: string, value: number): LeaderboardEntry =>
    entry(e, rank, { metrics: withMetric(id, mv(value)) });

  it.each(ids)("ignores the inherited %s when an entry has no own metric", (id) => {
    const has = own("a", 1, id, 5);
    const lacks = entry("b", 2);
    expect(validateLeaderboard({ entries: [has, lacks], metrics: protoMetrics(id), plotMetricId: id })).toEqual([]);
    expect(getPlotDomain([lacks], id)).toBeNull();
    expect(getPlotDomain([has, lacks], id)).toEqual({ min: 5, max: 5 });
    const asc = { metricId: id, order: "ascending" } as const;
    const desc = { metricId: id, order: "descending" } as const;
    expect(sortLeaderboardEntries([lacks, has], asc).map((e) => e.id)).toEqual(["a", "b"]);
    expect(sortLeaderboardEntries([lacks, has], desc).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it.each(ids)("exposes the own %s metric through getEntryMetric", (id) => {
    const has = own("a", 1, id, 5);
    expect(getEntryMetric(has, id)).toEqual(mv(5));
    expect(getEntryMetric(entry("b", 2), id)).toBeUndefined();
  });
});

describe("validateLeaderboard untyped input", () => {
  const loose = (value: unknown) => value as never;

  it("counts a missing interval as null", () => {
    const e = entry("a", 1, { metrics: { score: loose({ value: 0.5 }) } });
    expect(validateLeaderboard({ entries: [e], metrics })).toEqual([]);
    const noValue = entry("a", 1, { metrics: { score: loose({ value: null }) } });
    expect(validateLeaderboard({ entries: [noValue], metrics })).toEqual([]);
  });

  it("rejects a missing, string, fractional or negative sample count, and accepts null and 0", () => {
    const bad = [undefined, "12", 1.5, -1].map((sampleCount, i) => entry(`e${i}`, i + 1, { sampleCount: loose(sampleCount) }));
    expect(validateLeaderboard({ entries: bad, metrics })).toEqual(
      bad.map((e) => ({ type: "invalid-sample-count", entryId: e.id })),
    );
    expect(validateLeaderboard({ entries: [entry("a", 1, { sampleCount: null }), entry("b", 2, { sampleCount: 0 })], metrics })).toEqual([]);
  });

  it("rejects metrics that isn't an object, never throwing", () => {
    for (const bad of [null, undefined, 5, "x", [] as unknown]) {
      const e = entry("a", 1, { metrics: loose(bad) });
      expect(validateLeaderboard({ entries: [e], metrics }), String(bad)).toEqual([{ type: "invalid-entry-metrics", entryId: "a" }]);
    }
  });

  it("rejects a metric entry that isn't an object, never throwing or showing NaN", () => {
    for (const bad of [null, 5, "x", true]) {
      const e = entry("a", 1, { metrics: { score: loose(bad) } });
      expect(validateLeaderboard({ entries: [e], metrics }), String(bad)).toEqual([
        { type: "invalid-metric-value", entryId: "a", metricId: "score" },
      ]);
    }
  });

  it("rejects an unknown metric direction", () => {
    const odd = [{ ...metrics[0], direction: loose("sideways") }, { ...metrics[1], direction: loose(undefined) }];
    expect(validateLeaderboard({ entries: [], metrics: odd })).toEqual([
      { type: "invalid-direction", metricId: "score" },
      { type: "invalid-direction", metricId: "latency" },
    ]);
  });

  it("describes the new errors in words", () => {
    expect(describeLeaderboardError({ type: "invalid-entry-metrics", entryId: "a" })).toBe(
      'The metrics of "a" have to be an object that maps metric ids to values.',
    );
    expect(describeLeaderboardError({ type: "invalid-metric-value", entryId: "a", metricId: "m" })).toBe(
      'The value of "m" for "a" has to be an object with a value and an interval.',
    );
    expect(describeLeaderboardError({ type: "invalid-direction", metricId: "m" })).toBe(
      'The metric "m" has to be higher-is-better or lower-is-better.',
    );
  });
});
