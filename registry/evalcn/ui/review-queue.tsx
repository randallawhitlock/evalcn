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
  onError?: (error: unknown, itemId: string) => void;
  submitting?: boolean;
  isDirty?: (item: T) => boolean;
  onDraftDiscard?: (itemId: string) => void;
  onUndo?: (entry: ReviewUndoEntry) => void;
  shortcuts?: boolean | ReviewShortcuts;
  disabled?: boolean;
  className?: string;
}

type ReviewQueueFlagProps =
  | {
      flagged: readonly string[];
      onFlaggedChange: (id: string, flagged: boolean) => void;
    }
  | { flagged?: never; onFlaggedChange?: never };

type ReviewQueueSkipProps =
  | { onSkip: (id: string) => void }
  | { onSkip?: never };

export type ReviewQueueProps<T extends ReviewQueueItem> =
  ReviewQueueBaseProps<T> & ReviewQueueFlagProps & ReviewQueueSkipProps;

/** One local action, kept so a later undo can reverse it. */
interface UndoRecord extends ReviewUndoEntry {
  previousActiveId: string | null;
  /** Only for flag records: the state to restore. */
  previousFlagged?: boolean;
}

const MAX_UNDO_RECORDS = 50;

/** Per-item message, stored by kind so the item number is formatted at render time. */
type ItemError = { kind: "incomplete"; message: string } | { kind: "save-failed" };

/** Where the reviewer's focus last was inside the queue. */
type FocusZone = "item" | "submit" | "other";

/** A guarded move waiting for the reviewer's answer about an unsaved draft. */
interface PendingNavigation {
  itemId: string;
  proceed: () => void;
  opener: HTMLElement | null;
}

/** Focus is gone when nothing has it, or what has it was disabled or removed. */
function isFocusLost(): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body) return true;
  return !active.isConnected || active.matches(":disabled");
}

function withoutKey(
  record: Readonly<Record<string, ItemError>>,
  key: string,
): Record<string, ItemError> {
  return Object.fromEntries(
    Object.entries(record).filter(([entryKey]) => entryKey !== key),
  );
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
      return `The ${error.action} shortcut is empty.`;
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

  const headingId = useId();
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [errors, setErrors] = useState<Readonly<Record<string, ItemError>>>({});
  const [validated, setValidated] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [announcement, setAnnouncement] = useState("");
  const [undoDepth, setUndoDepth] = useState(0);
  const [pending, setPending] = useState<PendingNavigation | null>(null);

  // Async save callbacks read these, so they must see the latest render.
  const mountedRef = useRef(false);
  const activeIdRef = useRef(activeId);
  const itemsRef = useRef(items);
  const inFlightRef = useRef<Set<string>>(new Set());
  const undoStackRef = useRef<UndoRecord[]>([]);
  const itemRegionRef = useRef<HTMLElement | null>(null);
  const submitRef = useRef<HTMLButtonElement | null>(null);
  const focusZoneRef = useRef<FocusZone>("other");
  const keepEditingRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const previousActiveIdRef = useRef(activeId);
  const needsFocusCheckRef = useRef(false);
  const callbacksRef = useRef({
    onActiveIdChange,
    onError: props.onError,
    onUndo: props.onUndo,
  });

  useEffect(() => {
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

  // The confirmation takes focus, and gives it back to the control that opened
  // it once it closes (or to the item when that control is gone or disabled).
  useEffect(() => {
    if (pending !== null) {
      keepEditingRef.current?.focus();
      return;
    }
    const opener = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (opener === null) return;
    if (opener.isConnected && !opener.matches(":disabled")) {
      opener.focus();
    } else {
      itemRegionRef.current?.focus();
    }
  }, [pending]);
  const flagsWired = flagged !== undefined;
  const flaggedIds = flagged ?? [];

  const configErrors = validateReviewQueue({ items, activeId, shortcuts });
  const rootClass = cn(
    "@container rounded-xl border bg-card text-card-foreground",
    className,
  );

  const heading = (
    <h2 id={headingId} className="text-base font-semibold">
      {label}
    </h2>
  );

  if (configErrors.length > 0) {
    return (
      <section
        data-slot="review-queue"
        aria-labelledby={headingId}
        className={rootClass}
      >
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <div role="alert" className="space-y-1 text-sm text-destructive">
            {configErrors.map((error, index) => (
              <p key={index}>{describeConfigError(error)}</p>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const completion = getReviewQueueCompletion({ items, statuses });
  const progress = `${completion.completed} of ${completion.total} completed, ${completion.skipped} skipped${
    flagsWired ? `, ${flaggedIds.length} flagged` : ""
  }`;

  const activeIndex =
    activeId === null ? -1 : items.findIndex((item) => item.id === activeId);
  const activeItem = activeIndex === -1 ? null : items[activeIndex];
  const previousId =
    activeItem === null ? null : adjacentItemId(items, activeItem.id, -1);
  const nextId =
    activeItem === null ? null : adjacentItemId(items, activeItem.id, 1);

  // An answer for an item that is no longer active is stale.
  const confirming =
    pending !== null && activeItem !== null && pending.itemId === activeItem.id;
  const queueDisabled = disabled || submitting || confirming;

  function changeActiveId(id: string, reason: ReviewNavigationReason) {
    callbacksRef.current.onActiveIdChange(id, reason);
  }

  function pushUndo(record: UndoRecord) {
    undoStackRef.current = [...undoStackRef.current, record].slice(
      -MAX_UNDO_RECORDS,
    );
    setUndoDepth(undoStackRef.current.length);
  }

  /**
   * Every guarded move goes through here: it runs at once, or after the
   * reviewer decides what to do with the unsaved draft.
   */
  function requestNavigation(proceed: () => void) {
    if (activeItem !== null && props.isDirty?.(activeItem) === true) {
      const active = document.activeElement;
      setPending({
        itemId: activeItem.id,
        proceed,
        opener: active instanceof HTMLElement ? active : null,
      });
      return;
    }
    proceed();
  }

  function keepEditing() {
    restoreFocusRef.current = pending?.opener ?? null;
    setPending(null);
  }

  function discardDraft() {
    if (pending === null || activeItem === null) return;
    const { proceed, opener, itemId } = pending;
    restoreFocusRef.current = opener;
    setPending(null);
    props.onDraftDiscard?.(itemId);
    proceed();
  }

  /** Move by the reviewer's own action, remembering where they were. */
  function navigate(id: string, reason: "next" | "previous" | "select") {
    requestNavigation(() => performNavigate(id, reason));
  }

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
    if (activeItem === null || props.onSkip === undefined) return;
    requestNavigation(performSkip);
  }

  function performSkip() {
    const { onSkip } = props;
    if (activeItem === null || onSkip === undefined) return;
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
    const wasFlagged = flaggedIds.includes(activeItem.id);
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
    const record = [...undoStackRef.current]
      .reverse()
      .find((entry) => items.some((item) => item.id === entry.itemId));
    const target =
      record === undefined
        ? null
        : record.action === "flag"
          ? null
          : record.action === "navigate"
            ? record.previousActiveId
            : record.itemId;
    if (target !== null && target !== activeIdRef.current) {
      requestNavigation(undoLast);
    } else {
      undoLast();
    }
  }

  function undoLast() {
    const stack = [...undoStackRef.current];
    let record: UndoRecord | undefined;
    // A record whose item has left the queue is dropped; try the one before.
    while ((record = stack.pop()) !== undefined) {
      const target = record.itemId;
      if (items.some((item) => item.id === target)) break;
    }
    undoStackRef.current = stack;
    setUndoDepth(stack.length);
    if (record === undefined) return;

    if (record.action === "flag") {
      props.onFlaggedChange?.(record.itemId, record.previousFlagged ?? false);
    } else if (record.action === "navigate") {
      if (record.previousActiveId !== null) {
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

  function finishSave(startedId: string, failure: { error: unknown } | null) {
    if (!mountedRef.current) return;
    inFlightRef.current.delete(startedId);
    setInFlight(new Set(inFlightRef.current));
    const position = itemsRef.current.findIndex((i) => i.id === startedId);

    if (failure !== null) {
      setErrors((current) => ({
        ...current,
        [startedId]: { kind: "save-failed" },
      }));
      needsFocusCheckRef.current = true;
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

    setErrors((current) => withoutKey(current, startedId));
    pushUndo({
      action: "complete",
      itemId: startedId,
      previousActiveId: startedId,
    });
    if (position !== -1) setAnnouncement(`Saved item ${position + 1}.`);

    // Move only from the item that was saved, and only if it is still active.
    if (activeIdRef.current === startedId && position !== -1) {
      const after = adjacentItemId(itemsRef.current, startedId, 1);
      if (after !== null) {
        changeActiveId(after, "advance");
        return;
      }
    }
    needsFocusCheckRef.current = true;
  }

  function submitActive() {
    if (activeItem === null || queueDisabled) return;
    const item = activeItem;
    const startedId = item.id;
    if (inFlightRef.current.has(startedId)) return;

    const result = props.getCompletion(item);
    if (!result.complete) {
      setErrors((current) => ({
        ...current,
        [startedId]: { kind: "incomplete", message: result.message },
      }));
      setValidated((current) => new Set(current).add(startedId));
      return;
    }

    setErrors((current) => withoutKey(current, startedId));
    setValidated(
      (current) => new Set([...current].filter((id) => id !== startedId)),
    );
    inFlightRef.current.add(startedId);
    setInFlight(new Set(inFlightRef.current));

    let pending: void | Promise<void>;
    try {
      pending = props.onComplete(item);
    } catch (error) {
      finishSave(startedId, { error });
      return;
    }
    Promise.resolve(pending).then(
      () => finishSave(startedId, null),
      (error: unknown) => finishSave(startedId, { error }),
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitActive();
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (
      event.key === "Enter" &&
      (event.ctrlKey || event.metaKey) &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing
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
    skip: !queueDisabled && activeItem !== null && props.onSkip !== undefined,
    flag: !queueDisabled && activeItem !== null && flagsWired,
    undo: !queueDisabled && undoDepth > 0,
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
        if (nextId !== null) navigate(nextId, "next");
        break;
      case "previous":
        if (previousId !== null) navigate(previousId, "previous");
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
    return key === undefined || key === null ? null : key.toUpperCase();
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
    const saving = inFlight.has(activeItem.id);
    const itemError = errors[activeItem.id];
    const activeError =
      itemError === undefined
        ? undefined
        : itemError.kind === "incomplete"
          ? `Item ${activeIndex + 1} is not complete: ${itemError.message}`
          : `Item ${activeIndex + 1} was not saved. Your answers are kept, so you can try again.`;
    const context: ReviewItemContext = {
      index: activeIndex,
      total: items.length,
      status: getItemStatus(statuses, activeItem.id),
      flagged: flaggedIds.includes(activeItem.id),
      saving,
      showValidation: validated.has(activeItem.id),
      disabled: queueDisabled || saving,
    };
    itemArea = (
      <form
        aria-labelledby={headingId}
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        className="space-y-4"
      >
        <section
          ref={itemRegionRef}
          role="region"
          tabIndex={-1}
          aria-label={`Item ${activeIndex + 1} of ${items.length}`}
          data-slot="review-queue-item"
          className={focusRing}
        >
          {renderItem(activeItem, context)}
        </section>
        {activeError !== undefined && (
          <p role="alert" className="text-sm text-destructive">
            {activeError}
          </p>
        )}
        <div className="flex justify-end">
          <button
            ref={submitRef}
            type="submit"
            disabled={queueDisabled || saving}
            data-slot="review-queue-submit"
            className={cn(
              "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          >
            {saving ? "Saving…" : "Save and continue"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <section
      onKeyDown={handleShortcutKeyDown}
      onFocus={(event) => {
        const target = event.target;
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
      }}
      data-slot="review-queue"
      aria-labelledby={headingId}
      className={rootClass}
    >
      <div className="space-y-4 p-4 @min-[32rem]:p-6">
        {heading}

        <div
          role="group"
          aria-label="Queue actions"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            disabled={queueDisabled || previousId === null}
            onClick={() => {
              if (previousId !== null) navigate(previousId, "previous");
            }}
            aria-keyshortcuts={shortcutKey("previous") ?? undefined}
            className={buttonClass}
          >
            Previous item
            {keyHint("previous")}
          </button>
          <button
            type="button"
            disabled={queueDisabled || nextId === null}
            onClick={() => {
              if (nextId !== null) navigate(nextId, "next");
            }}
            aria-keyshortcuts={shortcutKey("next") ?? undefined}
            className={buttonClass}
          >
            Next item
            {keyHint("next")}
          </button>
          {props.onSkip !== undefined && (
            <button
              type="button"
              disabled={queueDisabled || activeItem === null}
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
              aria-pressed={
                activeItem !== null && flaggedIds.includes(activeItem.id)
              }
              onClick={toggleFlag}
              aria-keyshortcuts={shortcutKey("flag") ?? undefined}
              className={cn(
                buttonClass,
                activeItem !== null &&
                  flaggedIds.includes(activeItem.id) &&
                  "border-2 border-primary font-semibold",
              )}
            >
              {activeItem !== null && flaggedIds.includes(activeItem.id) && (
                <span aria-hidden="true">{"\u2713 "}</span>
              )}
              Flag item
              {keyHint("flag")}
            </button>
          )}
          <button
            type="button"
            disabled={queueDisabled || undoDepth === 0}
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
          {announcement !== "" && <p>{announcement}</p>}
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
                const isFlagged = flaggedIds.includes(item.id);
                const isActive = item.id === activeId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={queueDisabled}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => {
                        if (!isActive) navigate(item.id, "select");
                      }}
                      className={cn(
                        "min-h-11 w-full rounded-md border px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
                        isActive
                          ? "border-2 border-primary font-semibold"
                          : "border-input",
                        focusRing,
                      )}
                    >
                      {`Item ${index + 1}: ${status}${isFlagged ? ", flagged" : ""}`}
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
