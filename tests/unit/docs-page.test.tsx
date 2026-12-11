import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ComponentPage from "../../app/docs/[slug]/page";
import { componentSlugs } from "../../app/docs/content";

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
});
