import { describe, expect, it } from "vitest";

import {
  adjacentItemId,
  getReviewQueueCompletion,
  isTextEntryTarget,
  matchReviewShortcut,
  resolveReviewShortcuts,
  validateReviewQueue,
} from "@/registry/evalcn/ui/review-queue-state";

describe("validateReviewQueue", () => {
  it("accepts unique ids and a known active id", () => {
    expect(validateReviewQueue({ items: [{ id: "a" }, { id: "b" }], activeId: "b" })).toEqual([]);
  });
  it("rejects blank and duplicate ids and an unknown active id, in that order", () => {
    expect(
      validateReviewQueue({ items: [{ id: "a" }, { id: " " }, { id: "a" }], activeId: "zz" })
    ).toEqual([
      { type: "invalid-item-id", index: 1 },
      { type: "duplicate-item-id", itemId: "a" },
      { type: "unknown-active-id", activeId: "zz" },
    ]);
  });
  it("accepts a null active id", () => {
    expect(validateReviewQueue({ items: [{ id: "a" }], activeId: null })).toEqual([]);
  });
  it("rejects an empty shortcut and two actions on one key, ignoring case", () => {
    expect(
      validateReviewQueue({ items: [], activeId: null, shortcuts: { next: "", flag: "J" } })
    ).toEqual([{ type: "invalid-shortcut", action: "next" }]);
    expect(
      validateReviewQueue({ items: [], activeId: null, shortcuts: { skip: "J" } })
    ).toEqual([{ type: "duplicate-shortcut", key: "j", actions: ["next", "skip"] }]);
  });
});

describe("getReviewQueueCompletion", () => {
  it("counts a missing status as pending and is complete only when every item is completed", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(getReviewQueueCompletion({ items, statuses: { a: "completed", b: "skipped" } })).toEqual({
      complete: false, total: 3, completed: 1, skipped: 1, pending: 1,
    });
    expect(
      getReviewQueueCompletion({ items, statuses: { a: "completed", b: "completed", c: "completed" } }).complete
    ).toBe(true);
  });
  it("is not complete when there are no items", () => {
    expect(getReviewQueueCompletion({ items: [], statuses: {} })).toEqual({
      complete: false, total: 0, completed: 0, skipped: 0, pending: 0,
    });
  });
});

describe("adjacentItemId", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("returns neighbors by list order and null at the ends or for an unknown id", () => {
    expect(adjacentItemId(items, "b", 1)).toBe("c");
    expect(adjacentItemId(items, "b", -1)).toBe("a");
    expect(adjacentItemId(items, "c", 1)).toBeNull();
    expect(adjacentItemId(items, "a", -1)).toBeNull();
    expect(adjacentItemId(items, "gone", 1)).toBeNull();
  });
});

describe("resolveReviewShortcuts", () => {
  it("is off by default and when false", () => {
    expect(resolveReviewShortcuts(undefined)).toBeNull();
    expect(resolveReviewShortcuts(false)).toBeNull();
  });
  it("uses the defaults for true and merges overrides, with null turning one action off", () => {
    expect(resolveReviewShortcuts(true)).toEqual({ next: "j", previous: "k", skip: "s", flag: "f", undo: "z" });
    expect(resolveReviewShortcuts({ next: "n", undo: null })).toEqual({
      next: "n", previous: "k", skip: "s", flag: "f", undo: null,
    });
  });
});

describe("matchReviewShortcut", () => {
  const keys = resolveReviewShortcuts(true)!;
  const base = { ctrlKey: false, altKey: false, metaKey: false, isComposing: false, defaultPrevented: false, target: document.body };
  it("matches case-insensitively", () => {
    expect(matchReviewShortcut({ ...base, key: "J" }, keys)).toBe("next");
  });
  it("never matches with a modifier, during composition, after preventDefault or in a text field", () => {
    const textarea = document.createElement("textarea");
    expect(matchReviewShortcut({ ...base, key: "j", ctrlKey: true }, keys)).toBeNull();
    expect(matchReviewShortcut({ ...base, key: "j", isComposing: true }, keys)).toBeNull();
    expect(matchReviewShortcut({ ...base, key: "j", defaultPrevented: true }, keys)).toBeNull();
    expect(matchReviewShortcut({ ...base, key: "j", target: textarea }, keys)).toBeNull();
  });
});

describe("isTextEntryTarget", () => {
  function make(html: string): Element {
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const element = host.querySelector("[data-target]");
    if (element === null) throw new Error("Missing target");
    return element;
  }
  it("treats a checkbox input as not text entry", () => {
    expect(isTextEntryTarget(make('<input data-target type="checkbox">'))).toBe(false);
  });
  it("treats a text input as text entry", () => {
    expect(isTextEntryTarget(make('<input data-target type="text">'))).toBe(true);
  });
  it("treats an element inside contenteditable as text entry", () => {
    expect(isTextEntryTarget(make('<div contenteditable=""><b data-target>x</b></div>'))).toBe(true);
  });
  it("treats an element inside contenteditable=false as not text entry", () => {
    expect(isTextEntryTarget(make('<div contenteditable="false"><b data-target>x</b></div>'))).toBe(false);
  });
  it("treats null as not text entry", () => {
    expect(isTextEntryTarget(null)).toBe(false);
  });
});
