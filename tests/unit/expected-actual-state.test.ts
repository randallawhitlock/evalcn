import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_EXPECTED_ACTUAL_LIMITS,
  MAX_JSON_DEPTH,
  describeExpectedActualIssue,
  formatJsonPath,
  validateJsonValue,
  type ExpectedActualIssue,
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
    expect(validateJsonValue(new Array(1_000_000_000), "expected")).toEqual(tooLarge(10_000));
    expect(ownKeys).not.toHaveBeenCalled();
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
    for (const maxNodes of [null, "10", true]) {
      // @ts-expect-error deliberately not a number
      expect(validateJsonValue({ a: NaN }, "expected", { maxNodes })).toEqual({
        status: "invalid",
        issues: [{ type: "invalid-limit", limit: "maxNodes" }],
      });
    }
    expect(ownKeys).not.toHaveBeenCalled();
  });

  it("uses the default limit when maxNodes is left out", () => {
    const big = new Array(10_000).fill(0);
    expect(validateJsonValue(big, "expected", {})).toEqual(tooLarge(10_000));
    expect(validateJsonValue(big, "expected", { maxNodes: undefined })).toEqual(tooLarge(10_000));
    expect(validateJsonValue(big, "expected", { maxNodes: Number.MAX_SAFE_INTEGER })).toEqual({ status: "valid" });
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
