import { CopyButton } from "./copy-button";

/**
 * A shell command shown as raw output, wrapped rather than scrolled so it
 * fits a 320px screen, with a button that copies it.
 */
export function InstallCommand({ command }: { command: string }) {
  return (
    <div className="space-y-3">
      <pre className="rounded-lg border bg-muted px-4 py-3 font-mono text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <code>{command}</code>
      </pre>

      <CopyButton text={command} label="Copy command" />
    </div>
  );
}
