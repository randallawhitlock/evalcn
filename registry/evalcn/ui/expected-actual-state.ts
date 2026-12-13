// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Expected / Actual, from evalcn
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

/**
 * A JSON value. Here JSON null is a value, not "missing": missing means a key
 * that isn't there.
 *
 * The types say JSON, but a JavaScript caller can pass anything, so
 * validation decides what is safe to read. It reads properties only through
 * Reflect.ownKeys and Object.getOwnPropertyDescriptor, so no getter or toJSON
 * ever runs. A Proxy can't be told apart from the object it wraps, and its
 * traps can run code on any of those reads, so a Proxy isn't supported.
 */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type JsonSide = "expected" | "actual";

export type ExpectedActualLimitName = "maxNodes" | "maxRows" | "maxValueLength";

/** Each limit, when given, has to be a positive safe integer. */
export interface ExpectedActualLimits {
  /** The most values validation visits, counted across expected and actual together. */
  maxNodes?: number;
  /** The most rows the table shows. Display only. */
  maxRows?: number;
  /** The most characters of compact JSON one cell shows. Display only. */
  maxValueLength?: number;
}

export const DEFAULT_EXPECTED_ACTUAL_LIMITS: Readonly<Required<ExpectedActualLimits>> = Object.freeze({
  maxNodes: 10_000,
  maxRows: 500,
  maxValueLength: 2_000,
});

/** Each path is already formatted for people, by formatJsonPath. */
export type ExpectedActualIssue =
  | {
      type: "not-json";
      side: JsonSide;
      path: string;
      found: "undefined" | "function" | "symbol" | "bigint" | "object";
    }
  | { type: "non-finite-number"; side: JsonSide; path: string }
  | { type: "cycle"; side: JsonSide; path: string }
  | { type: "too-deep"; side: JsonSide; path: string }
  /** An array index with no own property. path is the hole's index. */
  | { type: "sparse-array"; side: JsonSide; path: string }
  /** An array with own keys other than its indices and length. path is the array. */
  | { type: "array-extra-property"; side: JsonSide; path: string }
  /** An object or array with an own symbol key. path is that container. */
  | { type: "symbol-key"; side: JsonSide; path: string }
  /** An own property defined by a getter or setter, never called. path is the property. */
  | { type: "accessor-property"; side: JsonSide; path: string }
  /** An own non-enumerable string key on a plain object. path is the property. */
  | { type: "hidden-property"; side: JsonSide; path: string }
  | { type: "invalid-tolerance" }
  | { type: "invalid-limit"; limit: ExpectedActualLimitName };

export type JsonValidation =
  | { status: "valid" }
  | { status: "invalid"; issues: readonly ExpectedActualIssue[] }
  | { status: "too-large"; nodes: "more-than"; maxNodes: number };

/**
 * A value's depth is the number of steps in its path: the root is at depth 0,
 * and its items and properties are at depth 1. A value deeper than this is
 * too-deep, reported at its own path, and isn't looked inside.
 */
export const MAX_JSON_DEPTH = 100;

type JsonPathSegment = string | number;

type PathIssueType = Exclude<ExpectedActualIssue["type"], "not-json" | "invalid-tolerance" | "invalid-limit">;

type NotJsonFound = Extract<ExpectedActualIssue, { type: "not-json" }>["found"];

/** One count of visited values. Comparison shares one between expected and actual. */
interface NodeBudget {
  readonly maxNodes: number;
  nodes: number;
}

/** A container the walk is going through, one property or index at a time. */
interface WalkFrame {
  readonly container: object;
  readonly segments: readonly JsonPathSegment[];
  /** A plain object's own string keys, or null for an array, whose indices run from 0 to length - 1. */
  readonly keys: readonly string[] | null;
  readonly length: number;
  next: number;
}

type WalkResult = { status: "walked"; issues: readonly ExpectedActualIssue[] } | { status: "too-large" };

function isValidLimit(limit: unknown): limit is number {
  return typeof limit === "number" && Number.isSafeInteger(limit) && limit > 0;
}

/**
 * Reads the descriptor's own fields only, so a get or set member on
 * Object.prototype can't make a data property look like an accessor.
 */
function isAccessor(descriptor: PropertyDescriptor): boolean {
  return (
    Object.prototype.hasOwnProperty.call(descriptor, "get") || Object.prototype.hasOwnProperty.call(descriptor, "set")
  );
}

const CANONICAL_INDEX = /^(?:0|[1-9]\d*)$/;

/** True for "0", "1", "2" and so on below length, never for "01", "-1" or "1.5". */
function isIndexBelow(key: string, length: number): boolean {
  return CANONICAL_INDEX.test(key) && Number(key) < length;
}

/**
 * An array's length is an own data property that can't be redefined as an
 * accessor. It's still read through its descriptor, like every other property.
 */
function arrayLength(array: readonly unknown[]): number {
  const length: unknown = Object.getOwnPropertyDescriptor(array, "length")?.value;
  // Only a Proxy, which isn't supported, can answer with anything but a number.
  return typeof length === "number" ? length : 0;
}

/**
 * Walks one side's value with an explicit stack, never recursion, so no input
 * can overflow the call stack. Each value it visits is one node of the budget:
 * the root, each own string-keyed property of a plain object, and each array
 * index, hole or not. As soon as the budget's count passes maxNodes the walk
 * stops, whatever it had found. Issues come out in document order, a
 * container's own issues before its contents'.
 *
 * It reads properties only through Reflect.ownKeys and
 * Object.getOwnPropertyDescriptor, called afresh each time. Array.isArray and
 * Object.getPrototypeOf are its only other reads.
 */
function walkJsonValue(root: unknown, side: JsonSide, budget: NodeBudget): WalkResult {
  const issues: ExpectedActualIssue[] = [];
  const frames: WalkFrame[] = [];
  // The containers on the path to the current value. Reaching one of them
  // again is a cycle. Reaching a value twice by different paths is not.
  const ancestors = new Set<object>();

  const report = (type: PathIssueType, segments: readonly JsonPathSegment[]) => {
    issues.push({ type, side, path: formatJsonPath(segments) });
  };
  const notJson = (found: NotJsonFound, segments: readonly JsonPathSegment[]) => {
    issues.push({ type: "not-json", side, path: formatJsonPath(segments), found });
  };
  /** Counts one visited value. False once the count has passed maxNodes. */
  const count = (): boolean => {
    budget.nodes += 1;
    return budget.nodes <= budget.maxNodes;
  };
  const push = (frame: WalkFrame) => {
    frames.push(frame);
    ancestors.add(frame.container);
  };
  const checkPrimitive = (value: unknown, segments: readonly JsonPathSegment[]) => {
    switch (typeof value) {
      case "number":
        if (!Number.isFinite(value)) report("non-finite-number", segments);
        return;
      case "undefined":
        return notJson("undefined", segments);
      case "function":
        return notJson("function", segments);
      case "symbol":
        return notJson("symbol", segments);
      case "bigint":
        return notJson("bigint", segments);
    }
  };

  /**
   * Checks a value that has been counted, and gives a container to walk its
   * own frame. False when an array's indices alone would pass maxNodes.
   */
  const enter = (value: unknown, segments: readonly JsonPathSegment[]): boolean => {
    if (segments.length > MAX_JSON_DEPTH) {
      report("too-deep", segments);
      return true;
    }
    if (typeof value !== "object" || value === null) {
      checkPrimitive(value, segments);
      return true;
    }
    if (ancestors.has(value)) {
      report("cycle", segments);
      return true;
    }

    if (Array.isArray(value)) {
      const length = arrayLength(value);
      // Every index is a node, hole or not. When the indices alone would pass
      // maxNodes, stop before listing the keys, so a huge array costs nothing.
      if (length > budget.maxNodes - budget.nodes) return false;
      let extraProperty = false;
      let symbolKey = false;
      for (const key of Reflect.ownKeys(value)) {
        if (typeof key === "symbol") symbolKey = true;
        else if (key !== "length" && !isIndexBelow(key, length)) extraProperty = true;
      }
      if (extraProperty) report("array-extra-property", segments);
      if (symbolKey) report("symbol-key", segments);
      push({ container: value, segments, keys: null, length, next: 0 });
      return true;
    }

    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      notJson("object", segments);
      return true;
    }
    // Reflect.ownKeys order, which for string keys is Object.keys order.
    const keys: string[] = [];
    let symbolKey = false;
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === "string") keys.push(key);
      else symbolKey = true;
    }
    if (symbolKey) report("symbol-key", segments);
    push({ container: value, segments, keys, length: keys.length, next: 0 });
    return true;
  };

  if (!count() || !enter(root, [])) return { status: "too-large" };

  while (frames.length > 0) {
    const frame = frames[frames.length - 1];
    if (frame.next === frame.length) {
      frames.pop();
      ancestors.delete(frame.container);
      continue;
    }
    const index = frame.next;
    frame.next += 1;
    if (!count()) return { status: "too-large" };

    const key: JsonPathSegment = frame.keys === null ? index : frame.keys[index];
    const segments = [...frame.segments, key];
    const descriptor = Object.getOwnPropertyDescriptor(frame.container, key);
    if (descriptor === undefined) {
      // An array index with no own property is a hole. A key that
      // Reflect.ownKeys listed always has a descriptor, except on a Proxy.
      if (frame.keys === null) report("sparse-array", segments);
    } else if (isAccessor(descriptor)) {
      report("accessor-property", segments);
    } else if (frame.keys !== null && !descriptor.enumerable) {
      report("hidden-property", segments);
    } else if (!enter(descriptor.value, segments)) {
      return { status: "too-large" };
    }
  }
  return { status: "walked", issues };
}

/**
 * Checks that an untrusted value is JSON that's safe to compare, without
 * running any of its code. options.maxNodes defaults to
 * DEFAULT_EXPECTED_ACTUAL_LIMITS.maxNodes and has to be a positive safe
 * integer. Exactly maxNodes values is fine. Passing it gives "too-large",
 * whatever issues the walk had found by then.
 */
export function validateJsonValue(
  value: unknown,
  side: JsonSide,
  options?: { maxNodes?: number },
): JsonValidation {
  const requested = options?.maxNodes;
  if (requested !== undefined && !isValidLimit(requested)) {
    return { status: "invalid", issues: [{ type: "invalid-limit", limit: "maxNodes" }] };
  }
  const maxNodes = requested ?? DEFAULT_EXPECTED_ACTUAL_LIMITS.maxNodes;
  const walked = walkJsonValue(value, side, { maxNodes, nodes: 0 });
  if (walked.status === "too-large") return { status: "too-large", nodes: "more-than", maxNodes };
  return walked.issues.length === 0 ? { status: "valid" } : { status: "invalid", issues: walked.issues };
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * Formats a path for people: "(root)", user.name, items[0], ["first name"].
 * Numbers are array indices, strings are object keys. A pointer alone can't
 * tell index 0 from key "0".
 */
export function formatJsonPath(segments: readonly (string | number)[]): string {
  if (segments.length === 0) return "(root)";
  return segments
    .map((segment, index) => {
      if (typeof segment === "number") return `[${segment}]`;
      if (IDENTIFIER.test(segment)) return index === 0 ? segment : `.${segment}`;
      return `[${JSON.stringify(segment)}]`;
    })
    .join("");
}

function describeFound(found: NotJsonFound): string {
  switch (found) {
    case "undefined":
      return "undefined";
    case "function":
      return "a function";
    case "symbol":
      return "a symbol";
    case "bigint":
      return "a bigint";
    case "object":
      return "an object that isn't plain data";
  }
}

export function describeExpectedActualIssue(issue: ExpectedActualIssue): string {
  switch (issue.type) {
    case "not-json":
      return `The ${issue.side} value at ${issue.path} isn't JSON: it's ${describeFound(issue.found)}.`;
    case "non-finite-number":
      return `The ${issue.side} value at ${issue.path} is a number that isn't finite.`;
    case "cycle":
      return `The ${issue.side} value refers back to itself at ${issue.path}.`;
    case "too-deep":
      return `The ${issue.side} value is nested more than ${MAX_JSON_DEPTH} levels deep at ${issue.path}.`;
    case "sparse-array":
      return `The ${issue.side} array has an empty slot at ${issue.path}.`;
    case "array-extra-property":
      return `The ${issue.side} array at ${issue.path} has properties besides its items.`;
    case "symbol-key":
      return `The ${issue.side} value at ${issue.path} has a symbol key.`;
    case "accessor-property":
      return `The ${issue.side} value at ${issue.path} is a getter or setter, so it wasn't read.`;
    case "hidden-property":
      return `The ${issue.side} value at ${issue.path} is a hidden (non-enumerable) property.`;
    case "invalid-tolerance":
      return "The tolerance has to be a finite number of 0 or more.";
    case "invalid-limit":
      return `The ${issue.limit} limit has to be a whole number of 1 or more.`;
  }
}
