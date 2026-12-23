import { runInNewContext } from "node:vm";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_EXPECTED_ACTUAL_LIMITS,
  MAX_JSON_DEPTH,
  describeExpectedActualIssue,
  escapeInvisible,
  formatJsonPath,
  compareExpectedActual,
  validateJsonValue,
  type ExpectedActualIssue,
  type ExpectedActualResult,
  type JsonValidation,
} from "@/registry/evalcn/ui/expected-actual-state";

const issues = (result: JsonValidation): readonly ExpectedActualIssue[] => {
  if (result.status !== "invalid") throw new Error(`Expected an invalid result, got "${result.status}".`);
  return result.issues;
};

/** Wraps 0 in `levels` arrays, without recursion, so the 0 sits at depth `levels`. */
const nest = (levels: number): unknown => {
  let value: unknown = 0;
  for (let i = 0; i < levels; i += 1) value = [value];
  return value;
};

const throwingGetter = (): PropertyDescriptor => ({
  enumerable: true,
  get() {
    throw new Error("getter ran");
  },
});

const tooLarge = (maxNodes: number) => ({ status: "too-large", nodes: "more-than", maxNodes });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("expected / actual validation", () => {
  it("exports its limits", () => {
    expect(DEFAULT_EXPECTED_ACTUAL_LIMITS).toEqual({ maxNodes: 10_000, maxRows: 500, maxValueLength: 2_000 });
    expect(MAX_JSON_DEPTH).toBe(100);
  });

  it("accepts JSON values of every kind without changing them", () => {
    for (const value of [null, true, false, 0, -0, 1.5, "", "text", [], {}]) {
      expect(validateJsonValue(value, "expected")).toEqual({ status: "valid" });
    }
    const nested = Object.freeze({
      a: Object.freeze([1, "x", null, Object.freeze({ b: false })]),
      c: Object.freeze({}),
    });
    expect(validateJsonValue(nested, "actual")).toEqual({ status: "valid" });
    expect(nested).toEqual({ a: [1, "x", null, { b: false }], c: {} });
  });

  it("accepts keys that share a name with an Object.prototype member", () => {
    const value: unknown = JSON.parse('{"__proto__":1,"constructor":2,"toString":3,"hasOwnProperty":4}');
    expect(validateJsonValue(value, "expected")).toEqual({ status: "valid" });
  });

  it("rejects cycles, depth past 100, NaN, undefined, functions and class instances with their paths", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(validateJsonValue(cyclic, "expected")).toEqual({
      status: "invalid",
      issues: [{ type: "cycle", side: "expected", path: "self" }],
    });

    const outer: Record<string, unknown> = {};
    outer.a = { b: [outer] };
    expect(issues(validateJsonValue(outer, "actual"))).toEqual([{ type: "cycle", side: "actual", path: "a.b[0]" }]);

    expect(validateJsonValue(nest(MAX_JSON_DEPTH), "expected")).toEqual({ status: "valid" });
    expect(issues(validateJsonValue(nest(MAX_JSON_DEPTH + 1), "expected"))).toEqual([
      { type: "too-deep", side: "expected", path: "[0]".repeat(101) },
    ]);

    expect(issues(validateJsonValue({ a: NaN }, "actual"))).toEqual([
      { type: "non-finite-number", side: "actual", path: "a" },
    ]);
    expect(issues(validateJsonValue([Infinity, -Infinity], "actual"))).toEqual([
      { type: "non-finite-number", side: "actual", path: "[0]" },
      { type: "non-finite-number", side: "actual", path: "[1]" },
    ]);

    expect(issues(validateJsonValue(undefined, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "(root)", found: "undefined" },
    ]);
    expect(issues(validateJsonValue({ a: undefined }, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "a", found: "undefined" },
    ]);
    expect(issues(validateJsonValue({ score() {} }, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "score", found: "function" },
    ]);
    expect(issues(validateJsonValue({ s: Symbol("s") }, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "s", found: "symbol" },
    ]);
    expect(issues(validateJsonValue({ n: BigInt(1) }, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "n", found: "bigint" },
    ]);

    class Point {
      x = 1;
    }
    for (const value of [new Date(), new Map(), new Point(), new Number(1), Object.create({ inherited: 1 })]) {
      expect(issues(validateJsonValue(value, "actual"))).toEqual([
        { type: "not-json", side: "actual", path: "(root)", found: "object" },
      ]);
    }
  });

  it("accepts a value reached twice when it isn't its own ancestor", () => {
    const shared = { x: 1 };
    expect(validateJsonValue({ a: shared, b: [shared, shared] }, "expected")).toEqual({ status: "valid" });
  });

  it("stops at depth 101 however deep the input goes, without overflowing the stack", () => {
    expect(issues(validateJsonValue(nest(100_000), "expected"))).toEqual([
      { type: "too-deep", side: "expected", path: "[0]".repeat(101) },
    ]);

    let deep: unknown = 0;
    for (let i = 0; i < 100_000; i += 1) deep = { a: deep };
    expect(issues(validateJsonValue(deep, "actual"))).toEqual([
      { type: "too-deep", side: "actual", path: Array.from({ length: 101 }, () => "a").join(".") },
    ]);
  });

  it("reads through descriptors and never runs a getter", () => {
    const value = {};
    Object.defineProperty(value, "total", {
      enumerable: true,
      get() {
        throw new Error("getter ran");
      },
    });
    expect(validateJsonValue(value, "actual")).toEqual({
      status: "invalid",
      issues: [{ type: "accessor-property", side: "actual", path: "total" }],
    });
  });

  it("reports getters, setters and accessors without a getter, on objects and arrays, without calling them", () => {
    const setterOnly = Object.defineProperty({}, "total", { enumerable: true, set() {} });
    const noGetter = Object.defineProperty({}, "total", { enumerable: true, get: undefined });
    for (const value of [setterOnly, noGetter]) {
      expect(issues(validateJsonValue(value, "actual"))).toEqual([
        { type: "accessor-property", side: "actual", path: "total" },
      ]);
    }

    const items = Object.defineProperty([1, 2], 1, throwingGetter());
    expect(issues(validateJsonValue({ items }, "actual"))).toEqual([
      { type: "accessor-property", side: "actual", path: "items[1]" },
    ]);

    // Non-enumerable and an accessor: the accessor is what's reported.
    const hiddenGetter = Object.defineProperty({}, "total", { ...throwingGetter(), enumerable: false });
    expect(issues(validateJsonValue(hiddenGetter, "actual"))).toEqual([
      { type: "accessor-property", side: "actual", path: "total" },
    ]);
  });

  it("never calls toJSON or a getter on a prototype", () => {
    const withToJson = {
      toJSON() {
        throw new Error("toJSON ran");
      },
    };
    expect(issues(validateJsonValue(withToJson, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "toJSON", found: "function" },
    ]);

    class Report {
      get total(): number {
        throw new Error("getter ran");
      }
    }
    expect(issues(validateJsonValue(new Report(), "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "(root)", found: "object" },
    ]);
  });

  it("reads properties only through own keys and descriptors, never [[Get]]", () => {
    // A Proxy isn't supported input. This one only records which operations
    // the walk uses: any property read through [[Get]] or [[Has]] throws.
    const probe = <T extends object>(target: T): T =>
      new Proxy(target, {
        get() {
          throw new Error("read through [[Get]]");
        },
        has() {
          throw new Error("read through [[Has]]");
        },
      });
    const value = probe({ a: probe([1, probe({ b: "x" })]), c: null });
    expect(validateJsonValue(value, "expected")).toEqual({ status: "valid" });
  });

  it("isn't fooled by a get or set member on Object.prototype", () => {
    // Null-prototype descriptors, so defining the second member doesn't inherit the first.
    const member = (value: unknown): PropertyDescriptor =>
      Object.assign(Object.create(null), { value, configurable: true, writable: true });
    let result: JsonValidation | undefined;
    try {
      Object.defineProperty(Object.prototype, "get", member(() => 1));
      Object.defineProperty(Object.prototype, "set", member(() => undefined));
      result = validateJsonValue({ a: 1, b: [2] }, "expected");
    } finally {
      Reflect.deleteProperty(Object.prototype, "get");
      Reflect.deleteProperty(Object.prototype, "set");
    }
    expect(result).toEqual({ status: "valid" });
  });

  it("rejects holes, extra array properties, symbol keys and hidden keys at their paths", () => {
    const sparse: unknown[] = [1, 2, 3];
    delete sparse[1];
    expect(validateJsonValue(sparse, "expected")).toEqual({
      status: "invalid",
      issues: [{ type: "sparse-array", side: "expected", path: "[1]" }],
    });
    expect(issues(validateJsonValue(Object.assign([1, 2], { note: "x" }), "expected"))).toEqual([
      { type: "array-extra-property", side: "expected", path: "(root)" },
    ]);
    expect(issues(validateJsonValue({ a: 1, [Symbol("s")]: 2 }, "expected"))).toEqual([
      { type: "symbol-key", side: "expected", path: "(root)" },
    ]);
    expect(
      issues(validateJsonValue(Object.defineProperty({ a: 1 }, "b", { value: 2, enumerable: false }), "expected")),
    ).toEqual([{ type: "hidden-property", side: "expected", path: "b" }]);
  });

  it("reports every hole at its own index", () => {
    expect(issues(validateJsonValue({ items: new Array(3) }, "actual"))).toEqual([
      { type: "sparse-array", side: "actual", path: "items[0]" },
      { type: "sparse-array", side: "actual", path: "items[1]" },
      { type: "sparse-array", side: "actual", path: "items[2]" },
    ]);
  });

  it("reports extra array properties and symbol keys once per container", () => {
    const tagged = Object.assign([1], { note: "x", "01": 1, "-1": 1, "1.5": 1, "4294967295": 1 });
    expect(issues(validateJsonValue(tagged, "expected"))).toEqual([
      { type: "array-extra-property", side: "expected", path: "(root)" },
    ]);

    const symbols = Object.defineProperty({ a: 1, [Symbol("one")]: 1 }, Symbol("two"), throwingGetter());
    expect(issues(validateJsonValue({ meta: symbols }, "expected"))).toEqual([
      { type: "symbol-key", side: "expected", path: "meta" },
    ]);

    const both = Object.assign([1], { note: "x", [Symbol("s")]: 1 });
    expect(issues(validateJsonValue(both, "expected"))).toEqual([
      { type: "array-extra-property", side: "expected", path: "(root)" },
      { type: "symbol-key", side: "expected", path: "(root)" },
    ]);
  });

  it("doesn't look inside a hidden property", () => {
    const value = Object.defineProperty({}, "b", { value: { c: NaN }, enumerable: false });
    expect(issues(validateJsonValue(value, "actual"))).toEqual([
      { type: "hidden-property", side: "actual", path: "b" },
    ]);
  });

  it("accepts an array's own length and a null-prototype object", () => {
    expect(validateJsonValue([1, 2], "expected")).toEqual({ status: "valid" });
    expect(validateJsonValue(Object.assign(Object.create(null), { a: 1 }), "expected")).toEqual({ status: "valid" });
    expect(validateJsonValue({ a: Object.assign(Object.create(null), { b: [1] }) }, "expected")).toEqual({
      status: "valid",
    });
  });

  it("reads array items by index whatever their enumerability, as JSON.stringify does", () => {
    const value = Object.defineProperty([0, 1], 0, { value: 2, enumerable: false });
    expect(validateJsonValue(value, "expected")).toEqual({ status: "valid" });
  });

  it("reports issues in document order", () => {
    const value = {
      b: NaN,
      1: undefined,
      c: { d: Object.assign([Infinity], { note: 1 }), e: () => 1 },
      f: new Date(),
    };
    expect(issues(validateJsonValue(value, "expected"))).toEqual([
      // Reflect.ownKeys puts integer-like keys first.
      { type: "not-json", side: "expected", path: '["1"]', found: "undefined" },
      { type: "non-finite-number", side: "expected", path: "b" },
      { type: "array-extra-property", side: "expected", path: "c.d" },
      { type: "non-finite-number", side: "expected", path: "c.d[0]" },
      { type: "not-json", side: "expected", path: "c.e", found: "function" },
      { type: "not-json", side: "expected", path: "f", found: "object" },
    ]);
  });

  it("counts nodes up to maxNodes, inclusive", () => {
    expect(validateJsonValue([1, 2], "expected", { maxNodes: 3 })).toEqual({ status: "valid" });
    expect(validateJsonValue([1, 2], "expected", { maxNodes: 2 })).toEqual({
      status: "too-large",
      nodes: "more-than",
      maxNodes: 2,
    });

    expect(validateJsonValue("x", "expected", { maxNodes: 1 })).toEqual({ status: "valid" });
    expect(validateJsonValue({ a: 1, b: 2 }, "expected", { maxNodes: 3 })).toEqual({ status: "valid" });
    expect(validateJsonValue({ a: 1, b: 2 }, "expected", { maxNodes: 2 })).toEqual(tooLarge(2));
    expect(validateJsonValue({ a: [1, 2] }, "expected", { maxNodes: 4 })).toEqual({ status: "valid" });
    expect(validateJsonValue({ a: [1, 2] }, "expected", { maxNodes: 3 })).toEqual(tooLarge(3));
  });

  it("allows exactly 10,000 nodes by default", () => {
    expect(validateJsonValue(new Array(9_999).fill(0), "expected")).toEqual({ status: "valid" });
    expect(validateJsonValue(new Array(10_000).fill(0), "expected")).toEqual(tooLarge(10_000));
  });

  it("counts every own string-keyed property and every index, but not symbol keys or extra array properties", () => {
    const getter = () => Object.defineProperty({}, "total", throwingGetter());
    expect(validateJsonValue(getter(), "actual", { maxNodes: 1 })).toEqual(tooLarge(1));
    expect(issues(validateJsonValue(getter(), "actual", { maxNodes: 2 }))).toEqual([
      { type: "accessor-property", side: "actual", path: "total" },
    ]);

    const hidden = () => Object.defineProperty({}, "b", { value: 1, enumerable: false });
    expect(validateJsonValue(hidden(), "actual", { maxNodes: 1 })).toEqual(tooLarge(1));
    expect(issues(validateJsonValue(hidden(), "actual", { maxNodes: 2 }))).toHaveLength(1);

    expect(validateJsonValue(new Array(3), "actual", { maxNodes: 3 })).toEqual(tooLarge(3));
    expect(issues(validateJsonValue(new Array(3), "actual", { maxNodes: 4 }))).toHaveLength(3);

    expect(issues(validateJsonValue({ [Symbol("s")]: 1 }, "actual", { maxNodes: 1 }))).toEqual([
      { type: "symbol-key", side: "actual", path: "(root)" },
    ]);
    expect(issues(validateJsonValue(Object.assign([], { note: 1 }), "actual", { maxNodes: 1 }))).toEqual([
      { type: "array-extra-property", side: "actual", path: "(root)" },
    ]);
  });

  it("counts holes, so a huge sparse array stops at the limit", () => {
    expect(validateJsonValue(new Array(1_000_000_000), "expected")).toEqual({
      status: "too-large",
      nodes: "more-than",
      maxNodes: 10_000,
    });
  });

  it("rejects an array whose length alone passes the limit without listing its keys", () => {
    const ownKeys = vi.spyOn(Reflect, "ownKeys");
    const result = validateJsonValue(new Array(1_000_000_000), "expected");
    const calls = ownKeys.mock.calls.length;
    ownKeys.mockRestore();
    expect(result).toEqual(tooLarge(10_000));
    expect(calls).toBe(0);
  });

  it("returns too-large as soon as the count passes maxNodes, whatever it had found", () => {
    expect(validateJsonValue({ a: NaN, b: [1, 2, 3] }, "expected", { maxNodes: 3 })).toEqual(tooLarge(3));
    expect(validateJsonValue([NaN, undefined, 1], "expected", { maxNodes: 3 })).toEqual(tooLarge(3));
  });

  it("stops a wide object at the limit without reading past it", () => {
    const wide = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i}`, i]));
    const reads = vi.spyOn(Object, "getOwnPropertyDescriptor");
    const result = validateJsonValue(wide, "actual");
    const calls = reads.mock.calls.length;
    reads.mockRestore();
    expect(result).toEqual(tooLarge(10_000));
    // Descriptor reads are how the walk reads a property, so they measure how far it went.
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(10_000);
  });

  it("stops a value that shares references exponentially at the limit", () => {
    let value: unknown = 0;
    for (let i = 0; i < 60; i += 1) value = { a: value, b: value };
    expect(validateJsonValue(value, "expected")).toEqual(tooLarge(10_000));
  });

  it("rejects a limit that isn't a positive safe integer", () => {
    for (const maxNodes of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(validateJsonValue(1, "expected", { maxNodes })).toEqual({
        status: "invalid",
        issues: [{ type: "invalid-limit", limit: "maxNodes" }],
      });
    }
  });

  it("rejects a limit an untyped caller got wrong, before walking", () => {
    const ownKeys = vi.spyOn(Reflect, "ownKeys");
    const results: JsonValidation[] = [];
    for (const maxNodes of [null, "10", true]) {
      // @ts-expect-error deliberately not a number
      results.push(validateJsonValue({ a: NaN }, "expected", { maxNodes }));
    }
    const calls = ownKeys.mock.calls.length;
    ownKeys.mockRestore();
    for (const result of results) {
      expect(result).toEqual({ status: "invalid", issues: [{ type: "invalid-limit", limit: "maxNodes" }] });
    }
    expect(calls).toBe(0);
  });

  it("uses the default limit when maxNodes is left out", () => {
    const big = new Array(10_000).fill(0);
    expect(validateJsonValue(big, "expected", {})).toEqual(tooLarge(10_000));
    expect(validateJsonValue(big, "expected", { maxNodes: undefined })).toEqual(tooLarge(10_000));
    expect(validateJsonValue(big, "expected", { maxNodes: Number.MAX_SAFE_INTEGER })).toEqual({ status: "valid" });
  });

  it("pins the depth decision: 100 arrays around [] are valid, and keys at path length 101 are too-deep", () => {
    let empty: unknown = [];
    for (let i = 0; i < 100; i += 1) empty = [empty];
    expect(validateJsonValue(empty, "expected")).toEqual({ status: "valid" });
    // The object sits at path length 100, so its two keys sit at 101.
    let value: unknown = { a: 1, b: 2 };
    for (let i = 0; i < 100; i += 1) value = [value];
    const path = (key: string) => `${"[0]".repeat(100)}.${key}`;
    expect(issues(validateJsonValue(value, "actual"))).toEqual([
      { type: "too-deep", side: "actual", path: path("a") },
      { type: "too-deep", side: "actual", path: path("b") },
    ]);
  });

  it("accepts an Array subclass holding valid items", () => {
    class List extends Array {}
    const list = new List();
    list.push(1, "two", null);
    expect(validateJsonValue(list, "expected")).toEqual({ status: "valid" });
  });

  it("rejects a plain object from another realm as not-json", () => {
    const foreign: unknown = runInNewContext("({ a: 1 })");
    expect(issues(validateJsonValue(foreign, "expected"))).toEqual([
      { type: "not-json", side: "expected", path: "(root)", found: "object" },
    ]);
  });

  it("formats paths for people", () => {
    expect(formatJsonPath([])).toBe("(root)");
    expect(formatJsonPath(["user", "first name", 0])).toBe('user["first name"][0]');
    expect(formatJsonPath(["items", 0, "sku"])).toBe("items[0].sku");
    expect(formatJsonPath(["0"])).toBe('["0"]');
  });

  it("formats keys that aren't identifiers as JSON strings", () => {
    expect(formatJsonPath([0])).toBe("[0]");
    expect(formatJsonPath([0, 1, "a"])).toBe("[0][1].a");
    expect(formatJsonPath(["$x", "_y", "a1"])).toBe("$x._y.a1");
    expect(formatJsonPath([""])).toBe('[""]');
    expect(formatJsonPath(["a/b", "a~b", "a.b", "1a"])).toBe('["a/b"]["a~b"]["a.b"]["1a"]');
    expect(formatJsonPath(['say "hi"', "line\nbreak", "back\\slash"])).toBe(
      '["say \\"hi\\""]["line\\nbreak"]["back\\\\slash"]',
    );
    expect(formatJsonPath(["café"])).toBe('["café"]');
  });

  it("describes each issue in words", () => {
    expect(describeExpectedActualIssue({ type: "accessor-property", side: "actual", path: "total" })).toBe(
      "The actual value at total is a getter or setter, so it wasn't read.",
    );
    expect(describeExpectedActualIssue({ type: "invalid-limit", limit: "maxRows" })).toBe(
      "The maxRows limit has to be a whole number of 1 or more.",
    );
  });

  const descriptions: [ExpectedActualIssue, string][] = [
    [
      { type: "not-json", side: "expected", path: "a", found: "function" },
      "The expected value at a isn't JSON: it's a function.",
    ],
    [
      { type: "not-json", side: "actual", path: "(root)", found: "undefined" },
      "The actual value at (root) isn't JSON: it's undefined.",
    ],
    [
      { type: "not-json", side: "expected", path: "s", found: "symbol" },
      "The expected value at s isn't JSON: it's a symbol.",
    ],
    [
      { type: "not-json", side: "expected", path: "n", found: "bigint" },
      "The expected value at n isn't JSON: it's a bigint.",
    ],
    [
      { type: "not-json", side: "actual", path: "when", found: "object" },
      "The actual value at when isn't JSON: it's an object that isn't plain data.",
    ],
    [
      { type: "non-finite-number", side: "actual", path: "score" },
      "The actual value at score is a number that isn't finite.",
    ],
    [{ type: "cycle", side: "expected", path: "self" }, "The expected value refers back to itself at self."],
    [
      { type: "too-deep", side: "actual", path: "a.b" },
      "The actual value is nested more than 100 levels deep at a.b.",
    ],
    [{ type: "sparse-array", side: "expected", path: "items[1]" }, "The expected array has an empty slot at items[1]."],
    [
      { type: "array-extra-property", side: "actual", path: "items" },
      "The actual array at items has properties besides its items.",
    ],
    [{ type: "symbol-key", side: "expected", path: "(root)" }, "The expected value at (root) has a symbol key."],
    [
      { type: "accessor-property", side: "expected", path: "total" },
      "The expected value at total is a getter or setter, so it wasn't read.",
    ],
    [
      { type: "hidden-property", side: "actual", path: "b" },
      "The actual value at b is a hidden (non-enumerable) property.",
    ],
    [{ type: "invalid-tolerance" }, "The tolerance has to be a finite number of 0 or more."],
    [{ type: "invalid-limit", limit: "maxNodes" }, "The maxNodes limit has to be a whole number of 1 or more."],
    [{ type: "invalid-limit", limit: "maxRows" }, "The maxRows limit has to be a whole number of 1 or more."],
    [
      { type: "invalid-limit", limit: "maxValueLength" },
      "The maxValueLength limit has to be a whole number of 1 or more.",
    ],
  ];

  it.each(descriptions)("describes %o", (issue, text) => {
    expect(describeExpectedActualIssue(issue)).toBe(text);
  });
});

const rows = (result: ExpectedActualResult) => {
  if (result.status !== "compared") throw new Error(`Expected a compared result, got "${result.status}".`);
  return result.rows;
};

describe("expected / actual comparison", () => {
  it("ignores key order", () => {
    expect(compareExpectedActual({ a: 1, b: 2 }, { b: 2, a: 1 })).toMatchObject({ matches: true, counts: { match: 2 } });
  });

  it("compares arrays by index and reports the extra items", () => {
    const r = compareExpectedActual([1, 2], [2, 1, 3]);
    expect(rows(r)).toEqual([
      { pointer: "/0", path: "[0]", status: "different", expected: 1, actual: 2 },
      { pointer: "/1", path: "[1]", status: "different", expected: 2, actual: 1 },
      { pointer: "/2", path: "[2]", status: "unexpected", actual: 3 },
    ]);
    expect(r).toMatchObject({ matches: false, counts: { match: 0, different: 2, missing: 0, unexpected: 1 } });
    expect(rows(compareExpectedActual([1, 2, 3], [1])).map((row) => [row.pointer, row.status])).toEqual([
      ["/0", "match"],
      ["/1", "missing"],
      ["/2", "missing"],
    ]);
  });

  it("lists expected's keys first, then the keys only actual has", () => {
    const r = compareExpectedActual({ b: 1, a: 1 }, { z: 1, a: 1, b: 1, y: 1 });
    expect(rows(r).map((row) => [row.pointer, row.status])).toEqual([
      ["/b", "match"],
      ["/a", "match"],
      ["/z", "unexpected"],
      ["/y", "unexpected"],
    ]);
  });

  it("treats JSON null as a value and a missing key as missing", () => {
    expect(rows(compareExpectedActual({ a: null }, {}))).toEqual([
      { pointer: "/a", path: "a", status: "missing", expected: null },
    ]);
    expect(rows(compareExpectedActual({ a: null }, { a: null }))[0].status).toBe("match");
    expect(rows(compareExpectedActual({ a: null }, { a: 0 }))[0].status).toBe("different");
  });

  it('never matches 1 and "1"', () => {
    expect(rows(compareExpectedActual(1, "1"))[0].status).toBe("different");
    expect(rows(compareExpectedActual(true, 1))[0].status).toBe("different");
    expect(rows(compareExpectedActual(null, false))[0].status).toBe("different");
  });

  it("matches 0 and -0, and numbers within tolerance", () => {
    expect(rows(compareExpectedActual(0, -0))[0].status).toBe("match");
    expect(rows(compareExpectedActual(1, 1.05))[0].status).toBe("different");
    expect(rows(compareExpectedActual(1, 1.5, { tolerance: 0.5 }))[0].status).toBe("match");
    expect(rows(compareExpectedActual(1, 1.5001, { tolerance: 0.5 }))[0].status).toBe("different");
    expect(rows(compareExpectedActual("1", "1.1", { tolerance: 5 }))[0].status).toBe("different");
  });

  it("matches a gap exactly equal to the tolerance for every whole-percent pair, and not one point less", () => {
    for (let a = 0; a <= 100; a += 1) {
      for (let b = 0; b <= 100; b += 1) {
        const gap = Math.abs(a - b);
        expect(rows(compareExpectedActual(a / 100, b / 100, { tolerance: gap / 100 }))[0].status, `${a} vs ${b}`).toBe("match");
        if (gap >= 1) {
          expect(
            rows(compareExpectedActual(a / 100, b / 100, { tolerance: (gap - 1) / 100 }))[0].status,
            `${a} vs ${b} one point less`,
          ).toBe("different");
        }
      }
    }
  });

  it("stays exact at tolerance 0 and doesn't let a huge tolerance overflow", () => {
    expect(rows(compareExpectedActual(0.3, 0.1 + 0.2))[0].status).toBe("different");
    expect(rows(compareExpectedActual(Number.MAX_VALUE, -Number.MAX_VALUE, { tolerance: Number.MAX_VALUE }))[0].status).toBe("different");
    expect(rows(compareExpectedActual(Number.MAX_VALUE, Number.MAX_VALUE / 2, { tolerance: Number.MAX_VALUE }))[0].status).toBe("match");
  });

  it("compares strings exactly, with no trimming or normalization", () => {
    expect(rows(compareExpectedActual("caf\u00e9", "cafe\u0301"))[0].status).toBe("different");
    expect(rows(compareExpectedActual("a ", "a"))[0].status).toBe("different");
    expect(rows(compareExpectedActual("a", "a"))[0].status).toBe("match");
  });

  it("matches two empty containers of the same kind, and not {} against []", () => {
    expect(rows(compareExpectedActual({}, {}))).toEqual([
      { pointer: "", path: "(root)", status: "match", expected: {}, actual: {} },
    ]);
    expect(rows(compareExpectedActual([], []))).toEqual([
      { pointer: "", path: "(root)", status: "match", expected: [], actual: [] },
    ]);
    expect(rows(compareExpectedActual({}, []))).toEqual([
      { pointer: "", path: "(root)", status: "different", expected: {}, actual: [] },
    ]);
  });

  it("reports one row for a type mismatch and for a missing subtree", () => {
    expect(rows(compareExpectedActual({ a: { b: 1, c: 2 } }, { a: [1] }))).toEqual([
      { pointer: "/a", path: "a", status: "different", expected: { b: 1, c: 2 }, actual: [1] },
    ]);
    expect(rows(compareExpectedActual({ a: { b: 1, c: 2 } }, {}))).toEqual([
      { pointer: "/a", path: "a", status: "missing", expected: { b: 1, c: 2 } },
    ]);
    expect(rows(compareExpectedActual({ a: 1 }, { a: { b: 1 } }))).toEqual([
      { pointer: "/a", path: "a", status: "different", expected: 1, actual: { b: 1 } },
    ]);
  });

  it("builds RFC 6901 pointers and readable paths for nested values", () => {
    const r = compareExpectedActual({ items: [{ "first name": "a" }] }, { items: [{ "first name": "b" }] });
    expect(rows(r)).toEqual([
      { pointer: "/items/0/first name", path: 'items[0]["first name"]', status: "different", expected: "a", actual: "b" },
    ]);
  });

  it("treats __proto__, constructor, toString, hasOwnProperty, the empty key, a/b and a~b as ordinary keys", () => {
    const json = '{"__proto__":1,"constructor":2,"toString":3,"hasOwnProperty":4,"":5,"a/b":6,"a~b":7}';
    const r = compareExpectedActual(JSON.parse(json), JSON.parse(json));
    expect(rows(r).map((row) => [row.pointer, row.path, row.status])).toEqual([
      ["/__proto__", "__proto__", "match"],
      ["/constructor", "constructor", "match"],
      ["/toString", "toString", "match"],
      ["/hasOwnProperty", "hasOwnProperty", "match"],
      ["/", '[""]', "match"],
      ["/a~1b", '["a/b"]', "match"],
      ["/a~0b", '["a~b"]', "match"],
    ]);
    expect(r).toMatchObject({ matches: true, counts: { match: 7 } });
  });

  it("never finds an inherited member as a present key", () => {
    expect(rows(compareExpectedActual(JSON.parse('{"constructor":1}'), {}))).toEqual([
      { pointer: "/constructor", path: "constructor", status: "missing", expected: 1 },
    ]);
    const actual: unknown = JSON.parse('{"toString":1,"hasOwnProperty":2,"__proto__":3}');
    expect(rows(compareExpectedActual({}, actual)).map((row) => [row.pointer, row.status])).toEqual([
      ["/toString", "unexpected"],
      ["/hasOwnProperty", "unexpected"],
      ["/__proto__", "unexpected"],
    ]);
  });

  it("reports issues from both sides before any comparison", () => {
    expect(compareExpectedActual({ a: NaN }, { a: NaN })).toEqual({
      status: "invalid",
      issues: [
        { type: "non-finite-number", side: "expected", path: "a" },
        { type: "non-finite-number", side: "actual", path: "a" },
      ],
    });
  });

  it("counts nodes across both sides, inclusive of the limit", () => {
    expect(compareExpectedActual([1], 1, { limits: { maxNodes: 3 } }).status).toBe("compared");
    expect(compareExpectedActual([1], [1], { limits: { maxNodes: 3 } })).toEqual(tooLarge(3));
  });

  it("returns too-large for 20,000 keys without walking past the limit or building rows", () => {
    const wide = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i}`, i]));
    const reads = vi.spyOn(Object, "getOwnPropertyDescriptor");
    const result = compareExpectedActual(wide, {});
    const calls = reads.mock.calls.length;
    reads.mockRestore();
    expect(result).toEqual(tooLarge(10_000));
    // Descriptor reads are the walk's contract (they're how a getter is never run), so they measure how far it went.
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(10_001);
  });

  it("rejects an invalid tolerance or limit before walking", () => {
    expect(compareExpectedActual(1, 1, { tolerance: -1, limits: { maxRows: 0, maxValueLength: 2.5 } })).toEqual({
      status: "invalid",
      issues: [
        { type: "invalid-tolerance" },
        { type: "invalid-limit", limit: "maxRows" },
        { type: "invalid-limit", limit: "maxValueLength" },
      ],
    });
    for (const tolerance of [NaN, Infinity, -0.1]) {
      expect(compareExpectedActual(1, 1, { tolerance })).toEqual({
        status: "invalid",
        issues: [{ type: "invalid-tolerance" }],
      });
    }
    expect(compareExpectedActual(1, 1, { limits: { maxNodes: 0 } })).toEqual({
      status: "invalid",
      issues: [{ type: "invalid-limit", limit: "maxNodes" }],
    });
    // A bad option means no walk, so the NaN is never reported.
    expect(compareExpectedActual(NaN, 1, { tolerance: -1 })).toEqual({
      status: "invalid",
      issues: [{ type: "invalid-tolerance" }],
    });
  });

  it("reports too-large even when the expected side already has an issue", () => {
    expect(compareExpectedActual({ f: () => 1 }, [1, 2, 3, 4, 5], { limits: { maxNodes: 3 } })).toEqual(tooLarge(3));
  });

  it("leaves row values whole, since maxValueLength is a display limit", () => {
    const long = "x".repeat(50);
    const r = compareExpectedActual(long, "y", { limits: { maxValueLength: 5 } });
    expect(rows(r)[0]).toMatchObject({ status: "different", expected: long, actual: "y" });
  });

  it("rejects an untyped null or string tolerance", () => {
    for (const tolerance of [null, "0.5"]) {
      expect(compareExpectedActual(1, 1, { tolerance: tolerance as unknown as number })).toEqual({
        status: "invalid",
        issues: [{ type: "invalid-tolerance" }],
      });
    }
  });

  it("returns every row whatever maxRows says", () => {
    const r = compareExpectedActual([1, 2, 3], [4, 5, 6], { limits: { maxRows: 1 } });
    expect(rows(r)).toHaveLength(3);
  });

  it("never runs a getter and doesn't mutate its inputs", () => {
    const expected = Object.freeze({ a: [1, { b: 2 }] });
    const actual = Object.freeze({ a: [1, { b: 3 }] });
    compareExpectedActual(expected, actual);
    expect(expected).toEqual({ a: [1, { b: 2 }] });
    const withGetter = Object.defineProperty({}, "a", throwingGetter());
    expect(compareExpectedActual(withGetter, {})).toEqual({
      status: "invalid",
      issues: [{ type: "accessor-property", side: "expected", path: "a" }],
    });
  });
});

describe("escapeInvisible and invisible characters in paths", () => {
  const show = (value: unknown) => escapeInvisible(JSON.stringify(value));

  it("makes values that differ only by an invisible character look different", () => {
    expect(show("yes")).toBe('"yes"');
    expect(show("yes\u200b")).toBe('"yes\\u200b"');
    expect(show("yes")).not.toBe(show("yes\u200b"));
  });

  it("escapes bidi controls, no-break spaces and astral tag characters", () => {
    expect(show("a\u202eb")).toBe('"a\\u202eb"');
    expect(show("a\u00a0b")).toBe('"a\\u00a0b"');
    expect(show("a\u{E0041}b")).toBe('"a\\udb40\\udc41b"');
  });

  it("leaves a plain space, structural newlines and tabs alone", () => {
    expect(escapeInvisible('{\n\t"a b": 1\n}')).toBe('{\n\t"a b": 1\n}');
  });

  it("keeps a literal backslash-u in data distinct from the invisible character", () => {
    const literal = show("\\u200b");
    expect(literal).toBe('"\\\\u200b"');
    expect(literal).not.toBe(show("\u200b"));
  });

  it("round-trips through JSON.parse", () => {
    for (const text of ["yes\u200b", "a\u202eb", "a\u00a0b", "t\u{E0041}", "\\u200b", "e\u200d\u{1F600}", "plain"]) {
      expect(JSON.parse(show(text))).toBe(text);
    }
  });

  it("escapes invisible characters in a key shown in a path", () => {
    expect(formatJsonPath(["k v"])).toBe('["k v"]');
    expect(formatJsonPath(["k v\u200b"])).toBe('["k v\\u200b"]');
    expect(formatJsonPath(["k v"])).not.toBe(formatJsonPath(["k v\u200b"]));
    expect(formatJsonPath(["a", "x\u202e"])).toBe('a["x\\u202e"]');
  });

  it("never lets an invisible character into the plain-identifier branch", () => {
    expect(formatJsonPath(["abc\u200b"])).toBe('["abc\\u200b"]');
    expect(formatJsonPath(["abc\n"])).toBe('["abc\\n"]');
  });
});
