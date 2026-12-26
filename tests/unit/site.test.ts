import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import robots from "../../app/robots";
import sitemap from "../../app/sitemap";
import { SITE_URL } from "../../components/docs/site";
import registry from "../../registry.json";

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

  it("points to the sitemap", () => {
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});
