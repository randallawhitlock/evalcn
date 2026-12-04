import Link from "next/link";
import { notFound } from "next/navigation";

import {
  PairwiseCompareDemo,
} from "../../../components/demos/pairwise-compare-demo";

const props = [
  ["prompt", "string", "Optional evaluation prompt"],
  ["responseA", "CompareResponse", "First response"],
  ["responseB", "CompareResponse", "Second response"],
  ["value", "Preference | null", "Selected preference"],
  ["onValueChange", "function", "Preference callback"],
  ["rationale", "string", "Current rationale"],
  ["onRationaleChange", "function", "Rationale callback"],
  ["onSubmit", "function", "Evaluation submission callback"],
  ["blind", "boolean", "Hide response labels"],
  ["showDiff", "boolean", "Highlight text differences"],
  ["requireRationale", "boolean", "Require nonempty rationale"],
  ["layout", "string", "Responsive, stacked or side-by-side"],
  ["disabled", "boolean", "Disable reviewer interaction"],
  ["submitting", "boolean", "Externally controlled pending state"],
  ["className", "string", "Additional CSS classes"],
] as const;

export default async function ComponentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (slug !== "pairwise-compare") {
    notFound();
  }

  return (
    <main className="mx-auto max-w-4xl space-y-10 px-5 py-12">
      <Link
        href="/"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        Back to evalcn
      </Link>

      <header className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">
          Pairwise Compare
        </h1>

        <p className="text-lg text-muted-foreground">
          Compare two AI-generated responses and collect
          a human preference with an optional rationale.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">
          Preview
        </h2>

        <PairwiseCompareDemo />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">
          Installation
        </h2>

        <p className="text-sm text-muted-foreground">
          Local registry installation for development.
        </p>

        <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-sm">
          pnpm dlx shadcn@latest add http://localhost:3000/r/pairwise-compare.json
        </pre>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">
          Usage
        </h2>

        <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-sm">
{`<PairwiseCompare
  prompt={prompt}
  responseA={responseA}
  responseB={responseB}
  value={preference}
  onValueChange={setPreference}
  rationale={rationale}
  onRationaleChange={setRationale}
  onSubmit={saveEvaluation}
  blind
  showDiff
/>`}
        </pre>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">
          Props
        </h2>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted">
              <tr>
                <th scope="col" className="p-3">Prop</th>
                <th scope="col" className="p-3">Type</th>
                <th scope="col" className="p-3">Description</th>
              </tr>
            </thead>

            <tbody>
              {props.map(([name, type, description]) => (
                <tr key={name} className="border-b last:border-0">
                  <th scope="row" className="p-3 font-mono text-xs">
                    {name}
                  </th>
                  <td className="p-3 font-mono text-xs">
                    {type}
                  </td>
                  <td className="p-3">
                    {description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">
          Accessibility
        </h2>

        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>Native keyboard-accessible preference controls.</li>
          <li>Visible focus indicators and semantic grouping.</li>
          <li>Ctrl or Cmd + Enter submits from within the form.</li>
          <li>Differences use highlighting and underlining.</li>
          <li>Submission errors are announced as alerts.</li>
        </ul>

        <p className="text-sm text-muted-foreground">
          WCAG 2.2 AA is the target.
          A complete accessibility audit is pending.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">
          Known limitations
        </h2>

        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>Responses currently render as plain text.</li>
          <li>Blind mode hides labels but does not secure identities.</li>
          <li>The consumer controls comparison ordering.</li>
          <li>Very large responses may require bounded diff processing.</li>
          <li>Evaluation persistence is the consumer&apos;s responsibility.</li>
        </ul>
      </section>
    </main>
  );
}
