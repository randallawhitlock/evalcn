import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment, type ReactNode } from "react";

import { CodeBlock } from "@/components/docs/code-block";
import {
  ComponentNav,
  ComponentNavDisclosure,
} from "@/components/docs/component-nav";
import { InstallCommand } from "@/components/docs/install-command";
import { SiteShell } from "@/components/docs/site-shell";

import {
  componentSlugs,
  getComponentDoc,
  type ComponentDoc,
  type KeyDoc,
  type PropDoc,
} from "../content";

// Only the documented slugs exist; any other path is a 404 at build time.
export const dynamicParams = false;

export function generateStaticParams() {
  return componentSlugs.map((slug) => ({ slug }));
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const doc = getComponentDoc(slug);

  return doc
    ? {
        title: doc.title,
        description: doc.summary,
        alternates: { canonical: `/docs/${slug}` },
      }
    : {};
}

const sections = [
  { id: "example", title: "Example" },
  { id: "states", title: "States" },
  { id: "installation", title: "Installation" },
  { id: "usage", title: "Usage" },
  { id: "props", title: "Props" },
  { id: "keyboard", title: "Keyboard" },
  { id: "accessibility", title: "Accessibility" },
  { id: "limitations", title: "Known limitations" },
] as const;

type SectionId = (typeof sections)[number]["id"];

function sectionTitle(id: SectionId): string {
  return sections.find((section) => section.id === id)?.title ?? id;
}

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-5">
      <h2
        id={`${id}-heading`}
        className="display-face text-[1.375rem] leading-[1.15] @3xl/docs:text-[1.625rem]"
      >
        {sectionTitle(id)}
      </h2>
      {children}
    </section>
  );
}

function ProseList({ items }: { items: readonly ReactNode[] }) {
  return (
    <ul className="max-w-[75ch] list-disc space-y-2.5 pl-5 leading-relaxed marker:text-muted-foreground">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function Keys({ keys }: { keys: KeyDoc["keys"] }) {
  return keys.map((combination, index) => (
    <Fragment key={combination.join("+")}>
      {index > 0 && <span className="px-1.5 text-muted-foreground">or</span>}
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        {combination.map((key, keyIndex) => (
          <Fragment key={key}>
            {keyIndex > 0 && <span aria-hidden="true">+</span>}
            <kbd>{key}</kbd>
          </Fragment>
        ))}
      </span>
    </Fragment>
  ));
}

const tableClass = "w-full border-collapse text-left text-[0.9375rem]";
const headCellClass = "px-3 py-2.5 text-sm font-semibold";
const cellClass = "px-3 py-3 align-top";

function PropDefault({ prop }: { prop: PropDoc }) {
  if (prop.required) return <span className="font-semibold">Required</span>;
  if (prop.defaultValue) return <code>{prop.defaultValue}</code>;
  return <span className="text-muted-foreground">None</span>;
}

/*
 * Reference data is a native table where the docs column is wide enough, and
 * a description list below that, so nothing scrolls sideways on a phone. Only
 * one of the two is displayed (and exposed to assistive technology) at a time.
 */
function PropsReference({ doc }: { doc: ComponentDoc }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border @3xl/docs:block">
        <table className={tableClass}>
          <caption className="sr-only">{doc.title} props</caption>
          <thead className="bg-muted">
            <tr>
              <th scope="col" className={`${headCellClass} w-[11rem]`}>
                Prop
              </th>
              <th scope="col" className={`${headCellClass} w-[25%]`}>
                Type
              </th>
              <th scope="col" className={`${headCellClass} w-[7rem]`}>
                Default
              </th>
              <th scope="col" className={headCellClass}>
                Description
              </th>
            </tr>
          </thead>
          <tbody>
            {doc.props.map((prop) => (
              <tr key={prop.name} className="border-t">
                <th scope="row" className={`${cellClass} font-normal`}>
                  <code className="font-semibold">{prop.name}</code>
                </th>
                <td className={`${cellClass} [overflow-wrap:anywhere]`}>
                  <code>{prop.type}</code>
                </td>
                <td className={cellClass}>
                  <PropDefault prop={prop} />
                </td>
                <td className={`${cellClass} leading-relaxed`}>
                  {prop.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="border-b @3xl/docs:hidden">
        {doc.props.map((prop) => (
          <div
            key={prop.name}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 border-t py-4"
          >
            <dt>
              <code className="font-semibold">{prop.name}</code>
            </dt>
            <dd className="text-sm">
              {prop.required ? (
                <span className="font-semibold">Required</span>
              ) : prop.defaultValue ? (
                <>
                  <span className="text-muted-foreground">Default</span>{" "}
                  <code>{prop.defaultValue}</code>
                </>
              ) : (
                <span className="text-muted-foreground">Optional</span>
              )}
            </dd>
            <dd className="col-span-2 text-muted-foreground [overflow-wrap:anywhere]">
              <span className="sr-only">Type: </span>
              <code>{prop.type}</code>
            </dd>
            <dd className="col-span-2 leading-relaxed">{prop.description}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function ConstantsReference({ doc }: { doc: ComponentDoc }) {
  if (!doc.constants) return null;

  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border @2xl/docs:block">
        <table className={tableClass}>
          <caption className="sr-only">{doc.title} exported constants</caption>
          <thead className="bg-muted">
            <tr>
              <th scope="col" className={`${headCellClass} w-[12rem]`}>
                Name
              </th>
              <th scope="col" className={`${headCellClass} w-[7rem]`}>
                Value
              </th>
              <th scope="col" className={headCellClass}>
                Meaning
              </th>
            </tr>
          </thead>
          <tbody>
            {doc.constants.map((constant) => (
              <tr key={constant.name} className="border-t">
                <th scope="row" className={`${cellClass} font-normal`}>
                  <code className="font-semibold">{constant.name}</code>
                </th>
                <td className={cellClass}>
                  <code>{constant.value}</code>
                </td>
                <td className={`${cellClass} leading-relaxed`}>
                  {constant.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="border-b @2xl/docs:hidden">
        {doc.constants.map((constant) => (
          <div
            key={constant.name}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 border-t py-4"
          >
            <dt>
              <code className="font-semibold">{constant.name}</code>
            </dt>
            <dd>
              <span className="sr-only">Value: </span>
              <code>{constant.value}</code>
            </dd>
            <dd className="col-span-2 leading-relaxed">
              {constant.description}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export default async function ComponentPage({ params }: PageProps) {
  const { slug } = await params;
  const doc = getComponentDoc(slug);

  if (!doc) {
    notFound();
  }

  return (
    <SiteShell current="docs" skipTo="page-header">
      <div className="mx-auto max-w-[90rem] px-4 pb-20 @3xl/page:px-8 @5xl/page:grid @5xl/page:grid-cols-[14rem_minmax(0,1fr)] @5xl/page:gap-12">
        <aside className="hidden border-r pt-10 pr-6 @5xl/page:block">
          {/* Sticks 1.5rem below the sticky site header, with 1.5rem to spare
              at the bottom of the viewport. */}
          <div className="sticky top-[calc(var(--site-header-height)+1.5rem)] -mx-1 max-h-[calc(100dvh-var(--site-header-height)-3rem)] overflow-y-auto px-1 py-1">
            <ComponentNav current={slug} idPrefix="sidebar" />
          </div>
        </aside>

        <div className="min-w-0 pt-6 @3xl/page:pt-10">
          <div className="mb-8 @5xl/page:hidden">
            <ComponentNavDisclosure current={slug} />
          </div>

          <header
            id="page-header"
            tabIndex={-1}
            className="max-w-[75ch] scroll-mt-6 space-y-4 outline-none"
          >
            <h1 className="display-face text-[1.875rem] leading-[1.08] @3xl/page:text-[2.375rem]">
              {doc.title}
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground @3xl/page:text-[1.0625rem]">
              {doc.summary}
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">Status:</span>{" "}
              {doc.status}
            </p>
          </header>

          <div className="mt-10 grid gap-10 @7xl/page:mt-12 @7xl/page:grid-cols-[minmax(0,1fr)_11rem] @7xl/page:gap-12">
            <nav
              aria-labelledby="on-this-page"
              className="@7xl/page:sticky @7xl/page:top-[calc(var(--site-header-height)+1.5rem)] @7xl/page:order-last @7xl/page:self-start"
            >
              <p id="on-this-page" className="mb-1 text-sm font-semibold">
                On this page
              </p>
              <ul className="flex flex-wrap gap-x-4 @7xl/page:flex-col @7xl/page:gap-x-0 @7xl/page:border-l">
                {sections
                  .filter((section) => section.id !== "states" || doc.states)
                  .map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="inline-flex min-h-11 items-center text-[0.9375rem] text-muted-foreground underline-offset-[0.2em] hover:text-foreground hover:underline @7xl/page:min-h-9 @7xl/page:pl-3"
                      >
                        {section.title}
                      </a>
                    </li>
                  ))}
              </ul>
            </nav>

            <div className="@container/docs min-w-0 space-y-16">
              <Section id="example">
                {/* The live example sits on its own stage, apart from the docs. */}
                <div className="stage-grid rounded-2xl border p-3 @3xl/docs:p-6">
                  {doc.example}
                </div>
              </Section>

              {doc.states && (
                <Section id="states">
                  <div className="space-y-10">
                    {doc.states.map((state) => (
                      <div key={state.id} className="space-y-3">
                        <h3
                          id={`state-${state.id}`}
                          className="scroll-mt-6 text-lg font-bold"
                        >
                          {state.title}
                        </h3>
                        <div className="max-w-[75ch] leading-relaxed">
                          {state.description}
                        </div>
                        {state.example}
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              <Section id="installation">
                <div className="max-w-[75ch] space-y-4">
                  <InstallCommand command={doc.install.command} />
                  <p className="leading-relaxed text-muted-foreground">
                    {doc.install.note}
                  </p>
                </div>
              </Section>

              <Section id="usage">
                <CodeBlock code={doc.usage.code} label="Usage example" />
                <ProseList items={doc.usage.notes} />
              </Section>

              <Section id="props">
                <PropsReference doc={doc} />

                {doc.types && (
                  <div className="space-y-3 pt-4">
                    <h3 id="types-heading" className="text-lg font-bold">
                      Types
                    </h3>
                    <CodeBlock code={doc.types} label="Type definitions" />
                  </div>
                )}

                {doc.constants && (
                  <div className="space-y-3 pt-4">
                    <h3 id="constants-heading" className="text-lg font-bold">
                      Exported constants
                    </h3>
                    <ConstantsReference doc={doc} />
                  </div>
                )}
              </Section>

              <Section id="keyboard">
                <div className="max-w-[75ch] overflow-hidden rounded-lg border">
                  <table className={tableClass}>
                    <caption className="sr-only">
                      {doc.title} keyboard interaction
                    </caption>
                    <thead className="bg-muted">
                      <tr>
                        <th scope="col" className={`${headCellClass} w-[45%]`}>
                          Keys
                        </th>
                        <th scope="col" className={headCellClass}>
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Rows can share keys, such as Enter or Space on a
                        header and on a cell, so they're keyed by position.
                        The list is static and never reorders. */}
                      {doc.keyboard.rows.map((row, index) => (
                        <tr key={index} className="border-t">
                          <th
                            scope="row"
                            className={`${cellClass} font-normal`}
                          >
                            <Keys keys={row.keys} />
                          </th>
                          <td className={`${cellClass} leading-relaxed`}>
                            {row.action}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {doc.keyboard.note && (
                  <p className="max-w-[75ch] leading-relaxed">
                    {doc.keyboard.note}
                  </p>
                )}
              </Section>

              <Section id="accessibility">
                <ProseList items={doc.accessibility} />

                <h3 id="motion-heading" className="pt-4 text-lg font-bold">
                  Motion
                </h3>
                <p className="max-w-[75ch] leading-relaxed">{doc.motion}</p>

                <h3
                  id="app-responsibilities-heading"
                  className="pt-4 text-lg font-bold"
                >
                  What your app still has to do
                </h3>
                <ProseList items={doc.appResponsibilities} />
              </Section>

              <Section id="limitations">
                <ProseList items={doc.limitations} />
              </Section>
            </div>
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
