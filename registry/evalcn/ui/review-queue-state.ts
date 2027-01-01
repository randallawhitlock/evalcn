// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Review Queue state, from evalcn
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

export type ReviewItemStatus = "pending" | "completed" | "skipped";

export interface ReviewQueueItem {
  readonly id: string;
}

/** A missing entry means "pending". */
export type ReviewStatuses = Readonly<Record<string, ReviewItemStatus | undefined>>;

export type ReviewNavigationReason = "next" | "previous" | "select" | "skip" | "advance" | "undo";

export type ReviewUndoAction = "navigate" | "skip" | "flag" | "complete";

export interface ReviewUndoEntry {
  itemId: string;
  action: ReviewUndoAction;
}

export type ReviewShortcutAction = "next" | "previous" | "skip" | "flag" | "undo";

/** Overrides per action: one character each, not a space. `null` turns one action off. */
export type ReviewShortcuts = Readonly<Partial<Record<ReviewShortcutAction, string | null | undefined>>>;

export type ResolvedReviewShortcuts = Readonly<Record<ReviewShortcutAction, string | null>>;

export const DEFAULT_REVIEW_SHORTCUTS: Readonly<Record<ReviewShortcutAction, string>> = {
  next: "j",
  previous: "k",
  skip: "s",
  flag: "f",
  undo: "z",
};

const SHORTCUT_ACTIONS: readonly ReviewShortcutAction[] = ["next", "previous", "skip", "flag", "undo"];

export type ReviewQueueConfigError =
  | { type: "invalid-item-id"; index: number }
  | { type: "duplicate-item-id"; itemId: string }
  | { type: "unknown-active-id"; activeId: string }
  | { type: "invalid-shortcut"; action: ReviewShortcutAction }
  | { type: "duplicate-shortcut"; key: string; actions: readonly ReviewShortcutAction[] };

export interface ReviewQueueCompletion {
  complete: boolean;
  total: number;
  completed: number;
  skipped: number;
  pending: number;
}

/** Reads only the record's own entries, so an id such as "constructor" is never an inherited value. */
export function getItemStatus(statuses: ReviewStatuses, id: string): ReviewItemStatus {
  return (Object.prototype.hasOwnProperty.call(statuses, id) ? statuses[id] : undefined) ?? "pending";
}

export function resolveReviewShortcuts(
  shortcuts: boolean | ReviewShortcuts | undefined
): ResolvedReviewShortcuts | null {
  if (shortcuts === undefined || shortcuts === false) return null;
  const overrides: ReviewShortcuts = shortcuts === true ? {} : shortcuts;
  const pick = (action: ReviewShortcutAction): string | null => {
    const override = overrides[action];
    return override === undefined ? DEFAULT_REVIEW_SHORTCUTS[action] : override;
  };
  return {
    next: pick("next"),
    previous: pick("previous"),
    skip: pick("skip"),
    flag: pick("flag"),
    undo: pick("undo"),
  };
}

export function validateReviewQueue(input: {
  items: readonly ReviewQueueItem[];
  activeId: string | null;
  shortcuts?: boolean | ReviewShortcuts | undefined;
}): readonly ReviewQueueConfigError[] {
  const errors: ReviewQueueConfigError[] = [];

  const seen = new Set<string>();
  const reported = new Set<string>();
  input.items.forEach((item, index) => {
    const id: unknown = item.id;
    if (typeof id !== "string" || id.trim() === "") {
      errors.push({ type: "invalid-item-id", index });
      return;
    }
    if (seen.has(id)) {
      if (!reported.has(id)) {
        reported.add(id);
        errors.push({ type: "duplicate-item-id", itemId: id });
      }
      return;
    }
    seen.add(id);
  });

  if (input.activeId !== null && !seen.has(input.activeId)) {
    errors.push({ type: "unknown-active-id", activeId: input.activeId });
  }

  const resolved = resolveReviewShortcuts(input.shortcuts);
  if (resolved) {
    const byKey = new Map<string, ReviewShortcutAction[]>();
    for (const action of SHORTCUT_ACTIONS) {
      const key = resolved[action];
      if (key === null) continue;
      // Keys with longer names, such as ArrowDown or Enter, and Space work the
      // native controls inside the queue, so a shortcut can't take them.
      if (typeof key !== "string" || [...key].length !== 1 || key.trim() === "") {
        errors.push({ type: "invalid-shortcut", action });
        continue;
      }
      const lower = key.toLowerCase();
      byKey.set(lower, [...(byKey.get(lower) ?? []), action]);
    }
    for (const [key, actions] of byKey) {
      if (actions.length > 1) errors.push({ type: "duplicate-shortcut", key, actions });
    }
  }

  return errors;
}

export function getReviewQueueCompletion(input: {
  items: readonly ReviewQueueItem[];
  statuses: ReviewStatuses;
}): ReviewQueueCompletion {
  let completed = 0;
  let skipped = 0;
  let pending = 0;
  for (const item of input.items) {
    const status = getItemStatus(input.statuses, item.id);
    if (status === "completed") completed += 1;
    else if (status === "skipped") skipped += 1;
    else pending += 1;
  }
  const total = input.items.length;
  return { complete: total > 0 && completed === total, total, completed, skipped, pending };
}

export function adjacentItemId(
  items: readonly ReviewQueueItem[],
  fromId: string,
  step: 1 | -1
): string | null {
  const index = items.findIndex((item) => item.id === fromId);
  if (index === -1) return null;
  return items[index + step]?.id ?? null;
}

const NON_TEXT_INPUT_TYPES = new Set(["button", "checkbox", "radio", "submit", "reset"]);

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") {
    return !NON_TEXT_INPUT_TYPES.has((target.getAttribute("type") ?? "text").toLowerCase());
  }
  const editable = target.closest("[contenteditable]");
  return editable !== null && editable.getAttribute("contenteditable")?.toLowerCase() !== "false";
}

export function matchReviewShortcut(
  event: Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "altKey" | "metaKey" | "isComposing" | "defaultPrevented" | "target"
  > &
    // Optional so existing callers keep compiling. A held key is not a repeat press.
    Partial<Pick<KeyboardEvent, "repeat">>,
  shortcuts: ResolvedReviewShortcuts
): ReviewShortcutAction | null {
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  if (event.isComposing || event.defaultPrevented) return null;
  if (event.repeat === true) return null;
  if (isTextEntryTarget(event.target)) return null;
  const key = event.key.toLowerCase();
  for (const action of SHORTCUT_ACTIONS) {
    const bound = shortcuts[action];
    if (bound !== null && bound.toLowerCase() === key) return action;
  }
  return null;
}
