import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ComponentPage from "../../app/docs/[slug]/page";
import { componentSlugs, getComponentDoc } from "../../app/docs/content";
import { componentGroups } from "../../components/docs/component-nav";

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("component docs page", () => {
  // Several components document the same keys for different actions, such as
  // Enter or Space on a column header and on a cell. The page must still give
  // every keyboard row its own React key.
  it.each(componentSlugs)("renders %s without duplicate React keys", async (slug) => {
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    });

    render(await ComponentPage({ params: Promise.resolve({ slug }) }));

    expect(errors.filter((message) => message.includes("same key"))).toEqual([]);
  });

  it("lists every documented component exactly once in the sidebar groups", () => {
    const listed = componentGroups.flatMap((group) =>
      group.items.map((item) => item.slug)
    );
    expect([...listed].sort()).toEqual([...componentSlugs].sort());
  });

  it("uses each docs page's own title in the sidebar", () => {
    for (const item of componentGroups.flatMap((group) => group.items)) {
      expect(item.title).toBe(getComponentDoc(item.slug)?.title);
    }
  });

  it.each(componentSlugs)("marks %s as the current page in the sidebar", async (slug) => {
    render(await ComponentPage({ params: Promise.resolve({ slug }) }));

    // The sidebar and the narrow-width disclosure hold the same links.
    const navs = screen.getAllByRole("navigation", { name: "Components" });
    expect(navs.length).toBeGreaterThan(0);
    for (const nav of navs) {
      const current = within(nav).getByRole("link", { current: "page" });
      expect(current).toHaveAttribute("href", `/docs/${slug}`);
      expect(within(nav).getAllByRole("link")).toHaveLength(componentSlugs.length);
    }
  });
});
