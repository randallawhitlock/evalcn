"use client";

/**
 * Review Queue, from evalcn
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

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

import {
  adjacentItemId,
  getItemStatus,
  getReviewQueueCompletion,
  matchReviewShortcut,
  resolveReviewShortcuts,
  validateReviewQueue,
  type ReviewItemStatus,
  type ReviewNavigationReason,
  type ReviewQueueConfigError,
  type ReviewQueueItem,
  type ReviewShortcutAction,
  type ReviewShortcuts,
  type ReviewStatuses,
  type ReviewUndoEntry,
} from "./review-queue-state";

export * from "./review-queue-state";

export interface ReviewItemContext {
  /** Zero-based position in `items`. */
  index: number;
  total: number;
  status: ReviewItemStatus;
  flagged: boolean;
  /** This item's save is in flight. */
  saving: boolean;
  showValidation: boolean;
  /** The queue is disabled, submitting, or this item is saving. */
  disabled: boolean;
}

export type ReviewCompletion =
  | { complete: true }
  | { complete: false; message: string };

interface ReviewQueueBaseProps<T extends ReviewQueueItem> {
  label: string;
  items: readonly T[];
  activeId: string | null;
  onActiveIdChange: (id: string, reason: ReviewNavigationReason) => void;
  statuses: ReviewStatuses;
  renderItem: (item: T, context: ReviewItemContext) => ReactNode;
  getCompletion: (item: T) => ReviewCompletion;
  onComplete: (item: T) => void | Promise<void>;
  onError?: ((error: unknown, itemId: string) => void) | undefined;
  submitting?: boolean | undefined;
  isDirty?: ((item: T) => boolean) | undefined;
  onDraftDiscard?: ((itemId: string) => void) | undefined;
  onUndo?: ((entry: ReviewUndoEntry) => void) | undefined;
  shortcuts?: boolean | ReviewShortcuts | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

type ReviewQueueFlagProps =
  | {
      flagged: readonly string[];
      onFlaggedChange: (id: string, flagged: boolean) => void;
    }
  | { flagged?: undefined; onFlaggedChange?: undefined };

type ReviewQueueSkipProps =
  | { onSkip: (id: string) => void }
  | { onSkip?: undefined };

export type ReviewQueueProps<T extends ReviewQueueItem> =
  ReviewQueueBaseProps<T> & ReviewQueueFlagProps & ReviewQueueSkipProps;

interface Announcement {
  text: string;
  key: number;
}

/** One local action, kept so a later undo can reverse it. */
interface UndoRecord extends ReviewUndoEntry {
  previousActiveId: string | null;
  /** Only for flag records: the state to restore. */
  previousFlagged?: boolean | undefined;
}

const MAX_UNDO_RECORDS = 50;

/** Per-item message, stored by kind so the item number is formatted at render time. */
type ItemError = { kind: "incomplete" } | { kind: "save-failed" };

/** Where the reviewer's focus last was inside the queue. */
type FocusZone = "item" | "submit" | "other";

/**
 * A guarded move, kept as what the reviewer asked for rather than where it
 * led when they asked. Its target is worked out when it runs, except that an
 * undo picks only from the records that existed when the reviewer asked.
 */
type NavigationIntent =
  | { type: "next" }
  | { type: "previous" }
  | { type: "select"; id: string }
  | { type: "skip" }
  | {
      type: "undo";
      /**
       * The undo stack when the reviewer asked. A save that finishes while
       * they decide about a draft adds a record of its own, and that record
       * must not take the place of the action they asked to undo.
       */
      stackWhenAsked: readonly UndoRecord[];
    };

/** A guarded move waiting for the reviewer's answer about an unsaved draft. */
interface PendingNavigation {
  itemId: string;
  intent: NavigationIntent;
  opener: HTMLElement | null;
}

/** The item an undo would make active, or null when it moves nowhere. */
function undoTarget(record: UndoRecord | undefined): string | null {
  if (record === undefined || record.action === "flag") return null;
  return record.action === "navigate" ? record.previousActiveId : record.itemId;
}

/** Focus is gone when nothing has it, or what has it was disabled or removed. */
function isFocusLost(): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body) return true;
  return !active.isConnected || active.matches(":disabled");
}

/** Focuses the control that opened something, or the item when that control is gone or disabled. */
function focusOpener(opener: HTMLElement | null, item: HTMLElement | null) {
  if (opener === null) return;
  if (opener.isConnected && !opener.matches(":disabled")) {
    opener.focus();
  } else {
    item?.focus();
  }
}

// Keyed by item id in a Map or Set, never a plain object, so an id such as
// "constructor" or "__proto__" can't collide with an inherited property.
function withEntry<V>(
  map: ReadonlyMap<string, V>,
  key: string,
  value: V,
): ReadonlyMap<string, V> {
  return new Map(map).set(key, value);
}

function withoutEntry<V>(
  map: ReadonlyMap<string, V>,
  key: string,
): ReadonlyMap<string, V> {
  if (!map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}

function withMember(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  return set.has(key) ? set : new Set(set).add(key);
}

function withoutMember(
  set: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> {
  if (!set.has(key)) return set;
  const next = new Set(set);
  next.delete(key);
  return next;
}

function reportCallbackError(error: unknown) {
  if (typeof globalThis.reportError === "function") {
    globalThis.reportError(error);
  } else {
    console.error(error);
  }
}

const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

const buttonClass = cn(
  "min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
  focusRing,
);

function describeConfigError(error: ReviewQueueConfigError): string {
  switch (error.type) {
    case "invalid-item-id":
      return `Item ${error.index + 1} has no id.`;
    case "duplicate-item-id":
      return `Two items share the id "${error.itemId}".`;
    case "unknown-active-id":
      return `The active item "${error.activeId}" is not in the queue.`;
    case "invalid-shortcut":
      return `The ${error.action} shortcut has to be one character, and not a space.`;
    case "duplicate-shortcut":
      return `"${error.key}" is assigned to more than one action.`;
  }
}

export function ReviewQueue<T extends ReviewQueueItem>(
  props: ReviewQueueProps<T>,
) {
  const {
    label,
    items,
    activeId,
    onActiveIdChange,
    statuses,
    renderItem,
    submitting = false,
    shortcuts,
    disabled = false,
    className,
    flagged,
  } = props;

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

  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [errors, setErrors] = useState<ReadonlyMap<string, ItemError>>(
    () => new Map(),
  );
  /** Items whose last save was rejected, until a save for them succeeds. */
  const [saveFailed, setSaveFailed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [validated, setValidated] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [announcement, setAnnouncement] = useState<Announcement>({ text: "", key: 0 });
  const [undoRecords, setUndoRecords] = useState<readonly UndoRecord[]>([]);
  const [pending, setPending] = useState<PendingNavigation | null>(null);
  /** The last confirmation dropped because its item stopped being active. */
  const [dropped, setDropped] = useState<PendingNavigation | null>(null);

  // Async save callbacks read these, so they must see the latest commit.
  const mountedRef = useRef(false);
  const activeIdRef = useRef(activeId);
  const itemsRef = useRef(items);
  const inFlightRef = useRef<Set<string>>(new Set());
  const undoStackRef = useRef<readonly UndoRecord[]>([]);
  // Counts every change of the active item, however it came about: a move the
  // queue asked for (even one the consumer has not committed yet, behind a
  // transition or a router) or one the consumer made itself. A save advances
  // only if the epoch is unchanged since it started, so moving away and back
  // still stops it.
  const navigationEpochRef = useRef(0);
  const itemRegionRef = useRef<HTMLElement | null>(null);
  const submitRef = useRef<HTMLButtonElement | null>(null);
  const focusZoneRef = useRef<FocusZone>("other");
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  /** The control in the queue that has focus, or lost it by being disabled or removed. */
  const lastControlRef = useRef<HTMLElement | null>(null);
  const keepEditingRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  /** The dropped confirmation whose focus has been dealt with. */
  const droppedHandledRef = useRef<PendingNavigation | null>(null);
  const previousActiveIdRef = useRef(activeId);
  const needsFocusCheckRef = useRef(false);
  const callbacksRef = useRef({
    onActiveIdChange,
    onError: props.onError,
    onUndo: props.onUndo,
  });

  // A layout effect, so there is no gap after a commit in which a resolving
  // save could still read the previous active id or items.
  useLayoutEffect(() => {
    if (activeIdRef.current !== activeId) navigationEpochRef.current += 1;
    activeIdRef.current = activeId;
    itemsRef.current = items;
    callbacksRef.current = {
      onActiveIdChange,
      onError: props.onError,
      onUndo: props.onUndo,
    };
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Disabling a focused control while a save is pending can drop focus to the
  // body, or leave it on the disabled element. So focus is judged by where it
  // last was (tracked below), and put back once the item or the save settles.
  useEffect(() => {
    if (previousActiveIdRef.current === activeId) return;
    previousActiveIdRef.current = activeId;
    const zone = focusZoneRef.current;
    const region = itemRegionRef.current;
    if (zone === "item") {
      if (isFocusLost() || region?.contains(document.activeElement)) {
        region?.focus();
      }
    } else if (zone === "submit" && isFocusLost()) {
      submitRef.current?.focus();
    }
  }, [activeId]);

  useEffect(() => {
    if (!needsFocusCheckRef.current) return;
    needsFocusCheckRef.current = false;
    if (focusZoneRef.current !== "other" && isFocusLost()) {
      submitRef.current?.focus();
    }
  }, [inFlight]);

  // A confirmation belongs to the item it was opened on. When the active item
  // changes under it, it is dropped for good, so it can never come back later
  // with a stale answer.
  if (pending !== null && pending.itemId !== activeId) {
    setPending(null);
    setDropped(pending);
  }

  // Focus that a dropped confirmation took goes back to its opener, once. React
  // runs effects again when a hidden page is shown again, and focus must not
  // jump then.
  useEffect(() => {
    if (droppedHandledRef.current === dropped) return;
    droppedHandledRef.current = dropped;
    if (dropped !== null && isFocusLost()) {
      focusOpener(dropped.opener, itemRegionRef.current);
    }
  }, [dropped]);

  // The confirmation takes focus, and gives it back to the control that opened
  // it once it closes.
  useEffect(() => {
    if (pending !== null) {
      keepEditingRef.current?.focus();
      return;
    }
    const opener = restoreFocusRef.current;
    restoreFocusRef.current = null;
    focusOpener(opener, itemRegionRef.current);
  }, [pending]);

  // A toolbar button can disable itself: Next on reaching the last item, Undo
  // on using up its stack. New item content can also remove the focused
  // control. Either drops focus to the page, where the shortcuts don't work,
  // so it goes to the item. This checks after every commit, because the
  // consumer may commit a move late, and it comes after the effects above, so
  // a place they chose wins.
  useEffect(() => {
    const control = lastControlRef.current;
    if (control === null || !isFocusLost()) return;
    const gone =
      !control.isConnected ||
      (control.matches(":disabled") &&
        toolbarRef.current?.contains(control) === true);
    if (!gone) return;
    lastControlRef.current = null;
    itemRegionRef.current?.focus();
  });

  const flagsWired = flagged !== undefined;
  const flaggedSet: ReadonlySet<string> = new Set(flagged);

  const configErrors = validateReviewQueue({ items, activeId, shortcuts });
  const rootClass = cn(
    "@container rounded-xl border bg-card text-card-foreground",
    className,
  );

  const heading = (
    <h2
      id={headingId}
      className="text-base font-semibold [overflow-wrap:anywhere]"
    >
      {label}
    </h2>
  );

  if (configErrors.length > 0) {
    return (
      <section
        ref={labelledRef}
        data-slot="review-queue"
        aria-labelledby={headingId}
        className={rootClass}
      >
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <div role="alert" className="space-y-1 text-sm text-destructive [overflow-wrap:anywhere]">
            {configErrors.map((error, index) => (
              <p key={index}>{describeConfigError(error)}</p>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const completion = getReviewQueueCompletion({ items, statuses });
  // Only ids that are items count, once each.
  const flaggedCount = items.filter((item) => flaggedSet.has(item.id)).length;
  const progress = `${completion.completed} of ${completion.total} completed, ${completion.skipped} skipped${
    flagsWired ? `, ${flaggedCount} flagged` : ""
  }`;
  const itemIds: ReadonlySet<string> = new Set(items.map((item) => item.id));
  // Records whose item has left the queue can't be undone, so they don't count.
  const canUndo = undoRecords.some((record) => itemIds.has(record.itemId));

  const activeIndex =
    activeId === null ? -1 : items.findIndex((item) => item.id === activeId);
  const activeItem = items[activeIndex] ?? null;
  const previousId =
    activeItem === null ? null : adjacentItemId(items, activeItem.id, -1);
  const nextId =
    activeItem === null ? null : adjacentItemId(items, activeItem.id, 1);
  const activeSaving = activeItem !== null && inFlight.has(activeItem.id);

  // An answer for an item that is no longer active is stale.
  const confirming =
    pending !== null && activeItem !== null && pending.itemId === activeItem.id;
  const queueDisabled = disabled || submitting || confirming;

  function changeActiveId(id: string, reason: ReviewNavigationReason) {
    // Every move but an advance is the reviewer's own, and stops a save that
    // started before it from advancing.
    if (reason !== "advance") navigationEpochRef.current += 1;
    callbacksRef.current.onActiveIdChange(id, reason);
  }

  // A new key makes a repeated message a new node, so it is read out again.
  function announce(text: string) {
    setAnnouncement((current) => ({ text, key: current.key + 1 }));
  }

  function setUndoStack(next: readonly UndoRecord[]) {
    undoStackRef.current = next;
    setUndoRecords(next);
  }

  function pushUndo(record: UndoRecord) {
    setUndoStack([...undoStackRef.current, record].slice(-MAX_UNDO_RECORDS));
  }

  /**
   * The newest undo record whose item is still in the queue, out of those
   * that were on the stack when the reviewer asked (by default, now).
   */
  function latestUndoRecord(
    stackWhenAsked: readonly UndoRecord[] = undoStackRef.current,
  ): UndoRecord | undefined {
    return [...undoStackRef.current]
      .reverse()
      .find(
        (record) =>
          stackWhenAsked.includes(record) && itemIds.has(record.itemId),
      );
  }

  /**
   * What a move does with the items as they are now, or null when it can no
   * longer happen (its target left the list, say, or the item it would skip
   * is saving). This is the one place that decides whether a move can happen
   * now; the perform functions keep their own guards only as a backstop.
   */
  function resolveIntent(intent: NavigationIntent): (() => void) | null {
    switch (intent.type) {
      case "next":
        return nextId === null ? null : () => performNavigate(nextId, "next");
      case "previous":
        return previousId === null
          ? null
          : () => performNavigate(previousId, "previous");
      case "select": {
        const { id } = intent;
        return id === activeId || !itemIds.has(id)
          ? null
          : () => performNavigate(id, "select");
      }
      case "skip":
        return activeItem === null ||
          props.onSkip === undefined ||
          inFlightRef.current.has(activeItem.id)
          ? null
          : performSkip;
      case "undo": {
        const target = undoTarget(latestUndoRecord(intent.stackWhenAsked));
        return target === null || target === activeId
          ? null
          : () => undoLast(intent.stackWhenAsked);
      }
    }
  }

  /**
   * Every guarded move goes through here: it runs at once, or after the
   * reviewer decides what to do with the unsaved draft.
   */
  function requestNavigation(intent: NavigationIntent) {
    if (
      activeItem !== null &&
      // A saving item's draft is the one being saved, so leaving never asks.
      !inFlightRef.current.has(activeItem.id) &&
      props.isDirty?.(activeItem) === true
    ) {
      const active = document.activeElement;
      setPending({
        itemId: activeItem.id,
        intent,
        opener: active instanceof HTMLElement ? active : null,
      });
      return;
    }
    resolveIntent(intent)?.();
  }

  function keepEditing() {
    restoreFocusRef.current = pending?.opener ?? null;
    setPending(null);
  }

  function discardDraft() {
    if (pending === null || !confirming) return;
    const { intent, opener, itemId } = pending;
    restoreFocusRef.current = opener;
    setPending(null);
    // Worked out now, not when the confirmation opened: the list may have
    // changed since. With nowhere left to go, the draft is kept, and the
    // reviewer is told why nothing moved.
    const move = resolveIntent(intent);
    if (move === null) {
      announce("That move is no longer available, so your draft was kept.");
      return;
    }
    // A saving item's draft is the one being saved, so it is never discarded.
    if (!inFlightRef.current.has(itemId)) props.onDraftDiscard?.(itemId);
    move();
  }

  /** Move by the reviewer's own action, remembering where they were. */
  function performNavigate(id: string, reason: "next" | "previous" | "select") {
    if (activeItem !== null) {
      pushUndo({
        action: "navigate",
        itemId: activeItem.id,
        previousActiveId: activeItem.id,
      });
    }
    changeActiveId(id, reason);
  }

  function skipActive() {
    if (activeItem === null || props.onSkip === undefined || activeSaving) {
      return;
    }
    requestNavigation({ type: "skip" });
  }

  function performSkip() {
    const { onSkip } = props;
    if (activeItem === null || onSkip === undefined) return;
    if (inFlightRef.current.has(activeItem.id)) return;
    onSkip(activeItem.id);
    pushUndo({
      action: "skip",
      itemId: activeItem.id,
      previousActiveId: activeItem.id,
    });
    if (nextId !== null) changeActiveId(nextId, "skip");
  }

  function toggleFlag() {
    const { onFlaggedChange } = props;
    if (activeItem === null || onFlaggedChange === undefined) return;
    const wasFlagged = flaggedSet.has(activeItem.id);
    pushUndo({
      action: "flag",
      itemId: activeItem.id,
      previousActiveId: activeItem.id,
      previousFlagged: wasFlagged,
    });
    onFlaggedChange(activeItem.id, !wasFlagged);
  }

  /** Undo asks first only when it would move away from an unsaved draft. */
  function requestUndo() {
    const record = latestUndoRecord();
    const target = undoTarget(record);
    if (target !== null && target !== activeIdRef.current) {
      requestNavigation({ type: "undo", stackWhenAsked: undoStackRef.current });
    } else {
      undoLast();
    }
  }

  /** Undoes the newest record of those on the stack when the reviewer asked. */
  function undoLast(
    stackWhenAsked: readonly UndoRecord[] = undoStackRef.current,
  ) {
    const stack = [...undoStackRef.current];
    const later: UndoRecord[] = [];
    let record: UndoRecord | undefined;
    while ((record = stack.pop()) !== undefined) {
      // Added since the reviewer asked, so kept, on top, for a later undo.
      if (!stackWhenAsked.includes(record)) later.unshift(record);
      // A record whose item has left the queue is dropped; try the one before.
      else if (itemIds.has(record.itemId)) break;
    }
    setUndoStack([...stack, ...later]);
    if (record === undefined) return;

    if (record.action === "flag") {
      props.onFlaggedChange?.(record.itemId, record.previousFlagged ?? false);
    } else if (record.action === "navigate") {
      if (
        record.previousActiveId !== null &&
        record.previousActiveId !== activeIdRef.current
      ) {
        changeActiveId(record.previousActiveId, "undo");
      }
    } else if (activeIdRef.current !== record.itemId) {
      changeActiveId(record.itemId, "undo");
    }
    // The consumer decides whether anything persisted is reverted.
    callbacksRef.current.onUndo?.({
      itemId: record.itemId,
      action: record.action,
    });
  }

  function finishSave(
    startedId: string,
    startedEpoch: number,
    failure: { error: unknown } | null,
  ) {
    if (!mountedRef.current) return;
    const position = itemsRef.current.findIndex((i) => i.id === startedId);
    const stillActive = activeIdRef.current === startedId;
    // Move only from the item that was saved, only if it is still active, and
    // only if the epoch is unchanged since the save started. So the active
    // item has not changed since, by the consumer or anyone else, not even
    // away and back, and the reviewer has not asked to move, even if the
    // consumer has not committed that move yet.
    const advanceTo =
      failure === null &&
      stillActive &&
      position !== -1 &&
      navigationEpochRef.current === startedEpoch
        ? adjacentItemId(itemsRef.current, startedId, 1)
        : null;

    // Set before the update below, which React 18 commits at once in an app
    // that still uses ReactDOM.render.
    if (advanceTo === null) needsFocusCheckRef.current = true;
    inFlightRef.current.delete(startedId);
    setInFlight(new Set(inFlightRef.current));

    if (failure !== null) {
      setErrors((current) =>
        withEntry(current, startedId, { kind: "save-failed" }),
      );
      setSaveFailed((current) => withMember(current, startedId));
      // The active item's failure shows in an alert. Any other item's would
      // pass unnoticed, so it is announced, numbered where the item is now.
      if (!stillActive && position !== -1) {
        announce(`Item ${position + 1} was not saved.`);
      }
      const { onError } = callbacksRef.current;
      if (onError) {
        try {
          onError(failure.error, startedId);
        } catch (callbackError) {
          reportCallbackError(callbackError);
        }
      }
      return;
    }

    setErrors((current) => withoutEntry(current, startedId));
    setSaveFailed((current) => withoutMember(current, startedId));
    pushUndo({
      action: "complete",
      itemId: startedId,
      previousActiveId: startedId,
    });
    if (position !== -1) announce(`Saved item ${position + 1}.`);
    // Checked again, because an app on ReactDOM.render can already have moved
    // in response to the updates above.
    if (advanceTo !== null && navigationEpochRef.current === startedEpoch) {
      changeActiveId(advanceTo, "advance");
    }
  }

  function submitActive() {
    if (activeItem === null || queueDisabled) return;
    const item = activeItem;
    const startedId = item.id;
    if (inFlightRef.current.has(startedId)) return;

    const result = props.getCompletion(item);
    if (!result.complete) {
      setErrors((current) =>
        withEntry(current, startedId, { kind: "incomplete" }),
      );
      setValidated((current) => withMember(current, startedId));
      return;
    }

    setErrors((current) => withoutEntry(current, startedId));
    setValidated((current) => withoutMember(current, startedId));
    inFlightRef.current.add(startedId);
    setInFlight(new Set(inFlightRef.current));
    const startedEpoch = navigationEpochRef.current;

    let saveResult: void | Promise<void>;
    try {
      saveResult = props.onComplete(item);
    } catch (error) {
      finishSave(startedId, startedEpoch, { error });
      return;
    }
    Promise.resolve(saveResult).then(
      () => finishSave(startedId, startedEpoch, null),
      (error: unknown) => finishSave(startedId, startedEpoch, { error }),
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitActive();
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    // Focus stays on, or comes back to, the submit button, so a held Enter
    // would save item after item. One press counts once. An input submits the
    // form too. Anything else in the item is the consumer's own.
    if (
      event.repeat &&
      event.key === "Enter" &&
      !event.nativeEvent.isComposing &&
      (event.target === submitRef.current ||
        event.target instanceof HTMLInputElement)
    ) {
      event.preventDefault();
      return;
    }

    if (
      event.nativeEvent.isComposing ||
      // Safari reports the keydown that ends IME composition as 229.
      event.keyCode === 229 ||
      event.repeat ||
      event.defaultPrevented
    ) {
      return;
    }
    if (
      event.key === "Enter" &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      submitActive();
    }
  }

  const shortcutKeys = resolveReviewShortcuts(shortcuts);

  /** Whether each action's toolbar button would be enabled right now. */
  const actionAvailable: Record<ReviewShortcutAction, boolean> = {
    next: !queueDisabled && nextId !== null,
    previous: !queueDisabled && previousId !== null,
    skip:
      !queueDisabled &&
      activeItem !== null &&
      !activeSaving &&
      props.onSkip !== undefined,
    flag: !queueDisabled && activeItem !== null && flagsWired,
    undo: !queueDisabled && canUndo,
  };

  function handleShortcutKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (shortcutKeys === null || confirming) return;
    const action = matchReviewShortcut(
      {
        key: event.key,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        isComposing: event.nativeEvent.isComposing,
        repeat: event.repeat,
        defaultPrevented: event.defaultPrevented,
        target: event.target,
      },
      shortcutKeys,
    );
    if (action === null || !actionAvailable[action]) return;
    event.preventDefault();
    // The same handlers the toolbar buttons use, so draft protection applies.
    switch (action) {
      case "next":
        requestNavigation({ type: "next" });
        break;
      case "previous":
        requestNavigation({ type: "previous" });
        break;
      case "skip":
        skipActive();
        break;
      case "flag":
        toggleFlag();
        break;
      case "undo":
        requestUndo();
        break;
    }
  }

  /** The key, for `aria-keyshortcuts` and the visible hint. Null when off. */
  function shortcutKey(action: ReviewShortcutAction): string | null {
    const key = shortcutKeys?.[action];
    if (key === undefined || key === null) return null;
    // Not when the capital is another key: "ß" becomes "SS", and "ı" an "I".
    const upper = key.toUpperCase();
    return upper.toLowerCase() === key.toLowerCase() ? upper : key;
  }

  function keyHint(action: ReviewShortcutAction): ReactNode {
    const key = shortcutKey(action);
    if (key === null) return null;
    return (
      <kbd
        aria-hidden="true"
        className="ml-2 rounded border bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
      >
        {key}
      </kbd>
    );
  }

  let itemArea: ReactNode;
  if (items.length === 0) {
    itemArea = (
      <p className="text-sm text-muted-foreground">No items to review.</p>
    );
  } else if (activeItem === null) {
    itemArea = (
      <p className="text-sm text-muted-foreground">No item selected.</p>
    );
  } else {
    const itemError = errors.get(activeItem.id);
    let activeError: string | undefined;
    if (itemError?.kind === "save-failed") {
      activeError = `Item ${activeIndex + 1} was not saved. Your answers are kept, so you can try again.`;
    } else if (itemError?.kind === "incomplete") {
      // Asked again on each render, so it never names an answer since given.
      const current = props.getCompletion(activeItem);
      if (!current.complete) {
        activeError = `Item ${activeIndex + 1} is not complete: ${current.message}`;
      }
    }
    const context: ReviewItemContext = {
      index: activeIndex,
      total: items.length,
      status: getItemStatus(statuses, activeItem.id),
      flagged: flaggedSet.has(activeItem.id),
      saving: activeSaving,
      showValidation: validated.has(activeItem.id),
      disabled: queueDisabled || activeSaving,
    };
    itemArea = (
      <form
        noValidate
        aria-labelledby={headingId}
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        className="space-y-4"
      >
        <section
          ref={itemRegionRef}
          role="region"
          tabIndex={-1}
          aria-label={`${label}: Item ${activeIndex + 1} of ${items.length}`}
          data-slot="review-queue-item"
          className={focusRing}
        >
          {renderItem(activeItem, context)}
        </section>
        {activeError !== undefined && (
          <p
            role="alert"
            className="text-sm text-destructive [overflow-wrap:anywhere]"
          >
            {activeError}
          </p>
        )}
        <div className="flex justify-end">
          <button
            ref={submitRef}
            type="submit"
            disabled={queueDisabled || activeSaving}
            data-slot="review-queue-submit"
            className={cn(
              "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          >
            {activeSaving ? "Saving…" : "Save and continue"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <section
      ref={labelledRef}
      onKeyDown={handleShortcutKeyDown}
      onFocus={(event) => {
        const target = event.target;
        lastControlRef.current = target;
        focusZoneRef.current = itemRegionRef.current?.contains(target)
          ? "item"
          : target === submitRef.current
            ? "submit"
            : "other";
      }}
      onBlur={(event) => {
        // A null relatedTarget means focus was lost (for example by disabling
        // the control), not moved, so the last zone is kept.
        const next = event.relatedTarget;
        if (next instanceof Node && !event.currentTarget.contains(next)) {
          focusZoneRef.current = "other";
        }
        // A control that is still there and enabled was left on purpose. When
        // only the window lost focus, the control is still the active element.
        const { target } = event;
        if (
          target.isConnected &&
          !target.matches(":disabled") &&
          document.activeElement !== target
        ) {
          lastControlRef.current = null;
        }
      }}
      data-slot="review-queue"
      aria-labelledby={headingId}
      className={rootClass}
    >
      <div className="space-y-4 p-4 @min-[32rem]:p-6">
        {heading}

        <div
          ref={toolbarRef}
          role="group"
          aria-label="Queue actions"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            disabled={queueDisabled || previousId === null}
            onClick={() => requestNavigation({ type: "previous" })}
            aria-keyshortcuts={shortcutKey("previous") ?? undefined}
            className={buttonClass}
          >
            Previous item
            {keyHint("previous")}
          </button>
          <button
            type="button"
            disabled={queueDisabled || nextId === null}
            onClick={() => requestNavigation({ type: "next" })}
            aria-keyshortcuts={shortcutKey("next") ?? undefined}
            className={buttonClass}
          >
            Next item
            {keyHint("next")}
          </button>
          {props.onSkip !== undefined && (
            <button
              type="button"
              disabled={queueDisabled || activeItem === null || activeSaving}
              onClick={skipActive}
              aria-keyshortcuts={shortcutKey("skip") ?? undefined}
              className={buttonClass}
            >
              Skip item
              {keyHint("skip")}
            </button>
          )}
          {flagsWired && (
            <button
              type="button"
              disabled={queueDisabled || activeItem === null}
              aria-pressed={activeItem !== null && flaggedSet.has(activeItem.id)}
              onClick={toggleFlag}
              aria-keyshortcuts={shortcutKey("flag") ?? undefined}
              className={cn(
                buttonClass,
                activeItem !== null &&
                  flaggedSet.has(activeItem.id) &&
                  "border-2 border-primary font-semibold",
              )}
            >
              {activeItem !== null && flaggedSet.has(activeItem.id) && (
                <span aria-hidden="true">{"\u2713 "}</span>
              )}
              Flag item
              {keyHint("flag")}
            </button>
          )}
          <button
            type="button"
            disabled={queueDisabled || !canUndo}
            onClick={requestUndo}
            aria-keyshortcuts={shortcutKey("undo") ?? undefined}
            className={buttonClass}
          >
            Undo
            {keyHint("undo")}
          </button>
        </div>

        <div aria-live="polite" className="text-sm text-muted-foreground">
          <p>{progress}</p>
          {announcement.text !== "" && (
            <p key={announcement.key}>{announcement.text}</p>
          )}
          {completion.complete && <p>All items reviewed.</p>}
        </div>

        {confirming && activeItem !== null && (
          <div
            role="alertdialog"
            aria-labelledby={`${headingId}-unsaved-title`}
            aria-describedby={`${headingId}-unsaved-message`}
            data-slot="review-queue-unsaved"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                keepEditing();
              }
            }}
            className="space-y-3 rounded-md border-2 border-primary p-4"
          >
            <h3
              id={`${headingId}-unsaved-title`}
              className="text-sm font-semibold"
            >
              Unsaved changes
            </h3>
            <p id={`${headingId}-unsaved-message`} className="text-sm">
              {`Item ${activeIndex + 1} has unsaved changes.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                ref={keepEditingRef}
                type="button"
                onClick={keepEditing}
                className={buttonClass}
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={discardDraft}
                className={buttonClass}
              >
                Discard changes
              </button>
            </div>
          </div>
        )}

        {itemArea}

        {items.length > 0 && (
          <details data-slot="review-queue-list">
            <summary
              aria-disabled={confirming ? "true" : undefined}
              onClick={(event) => {
                if (confirming) event.preventDefault();
              }}
              onKeyDown={(event) => {
                // Enter and Space activate a summary on keydown or keyup.
                if (confirming && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                }
              }}
              onKeyUp={(event) => {
                if (confirming && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                }
              }}
              className={cn(
                "min-h-11 cursor-pointer rounded-md py-2 text-sm font-medium",
                focusRing,
              )}
            >
              All items ({items.length})
            </summary>
            <ol className="mt-2 space-y-1">
              {items.map((item, index) => {
                const status = getItemStatus(statuses, item.id);
                const isFlagged = flaggedSet.has(item.id);
                const notSaved = saveFailed.has(item.id);
                const isActive = item.id === activeId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={queueDisabled}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => {
                        if (!isActive) {
                          requestNavigation({ type: "select", id: item.id });
                        }
                      }}
                      className={cn(
                        "min-h-11 w-full rounded-md border px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
                        isActive
                          ? "border-2 border-primary font-semibold"
                          : "border-input",
                        focusRing,
                      )}
                    >
                      {`Item ${index + 1}: ${status}${isFlagged ? ", flagged" : ""}${notSaved ? ", not saved" : ""}`}
                    </button>
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </div>
    </section>
  );
}
