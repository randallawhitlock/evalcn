import { SiteShell } from "@/components/docs/site-shell";
import { ComponentIndex } from "@/components/docs/landing/component-index";
import { Hero } from "@/components/docs/landing/hero";
import { MarkupSection } from "@/components/docs/landing/markup-section";
import { MeasureSection } from "@/components/docs/landing/measure-section";

/**
 * The landing page tells one story in three parts, compare, mark up and
 * measure, then lists every component.
 */
export default function HomePage() {
  return (
    <SiteShell current="home">
      <Hero />
      <MarkupSection />
      <MeasureSection />
      <ComponentIndex />
    </SiteShell>
  );
}
