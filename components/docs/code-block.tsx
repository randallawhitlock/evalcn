/**
 * A block of source code. Long lines scroll inside the block, so the block is
 * a labelled, focusable region that keyboard users can scroll too.
 */
export function CodeBlock({
  code,
  label,
}: {
  code: string;
  label: string;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border bg-muted"
    >
      <pre className="w-max min-w-full p-4 font-mono text-[0.8125rem] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}
