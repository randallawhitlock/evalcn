import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { generateMetadata } from "../../app/docs/[slug]/page";
import { metadata as layoutMetadata } from "../../app/layout";
import { metadata as homeMetadata } from "../../app/page";
import robots from "../../app/robots";
import sitemap from "../../app/sitemap";
import { SITE_URL } from "../../components/docs/site";
import registry from "../../registry.json";

// The layout loads its styles and fonts through build steps that tests don't have.
vi.mock("../../app/globals.css", () => ({}));
vi.mock("next/font/google", () => {
  const font = () => ({ variable: "" });
  return {
    Archivo: font,
    Atkinson_Hyperlegible_Mono: font,
    Atkinson_Hyperlegible_Next: font,
  };
});

const names = registry.items.map(({ name }) => name);

describe("the site address", () => {
  it("is a bare origin, so paths can be added to it", () => {
    expect(new URL(SITE_URL).origin).toBe(SITE_URL);
  });

  it("is the registry's homepage", () => {
    expect(registry.homepage).toBe(SITE_URL);
  });

  it("is the one the weekly check installs from", () => {
    const workflow = readFileSync(".github/workflows/live-site.yml", "utf8");
    expect(workflow).toContain(`EVALCN_SMOKE_SITE: ${SITE_URL}\n`);
  });

  it("leads to every component's docs page from the README", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(names.filter((name) => !readme.includes(`(${SITE_URL}/docs/${name})`))).toEqual([]);
  });
});

describe("what search engines get", () => {
  it("lists the home page and every component's docs page, and nothing else", () => {
    expect(sitemap().map(({ url }) => url).sort()).toEqual(
      [SITE_URL, ...names.map((name) => `${SITE_URL}/docs/${name}`)].sort()
    );
  });

  it("gives each page its own canonical address", async () => {
    // One in the layout would be passed down to every page without its own.
    expect(layoutMetadata.alternates).toBeUndefined();
    expect(String(layoutMetadata.metadataBase)).toBe(`${SITE_URL}/`);
    expect(homeMetadata.alternates?.canonical).toBe("/");
    const docs = await generateMetadata({ params: Promise.resolve({ slug: "score-delta" }) });
    expect(docs.alternates?.canonical).toBe("/docs/score-delta");
  });

  it("lets every page be read, and points to the sitemap", () => {
    expect(robots().rules).toEqual({ userAgent: "*", allow: "/" });
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});
