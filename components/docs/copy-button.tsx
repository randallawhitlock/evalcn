"use client";

import { useEffect, useState } from "react";

type CopyState = "idle" | "copied" | "failed";

const messages: Readonly<Record<CopyState, string>> = {
  idle: "",
  copied: "Copied to the clipboard.",
  failed: "Copy failed. Select the command and copy it yourself.",
};

/**
 * Copies `text` to the clipboard. The button keeps its label; the result is
 * announced through a status message next to it.
 */
export function CopyButton({
  text,
  label,
}: {
  text: string;
  label: string;
}) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;

    const timer = window.setTimeout(() => setState("idle"), 4000);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 items-center rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted"
      >
        {label}
      </button>

      <p role="status" className="text-sm text-muted-foreground">
        {/* Keyed so the message fades in each time; the live region stays. */}
        <span
          key={state}
          className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
        >
          {messages[state]}
        </span>
      </p>
    </div>
  );
}
