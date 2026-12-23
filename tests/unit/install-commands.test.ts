import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { componentDocs } from "@/app/docs/content";
import { installCommand, SHADCN_VERSION } from "@/components/docs/install";
import packageJson from "@/package.json";
import registry from "@/registry.json";

describe("install commands", () => {
  it("documents every registry item with its own command", () => {
    const documented = Object.fromEntries(
      Object.entries(componentDocs).map(([slug, doc]) => [slug, doc.install.command])
    );
    const expected = Object.fromEntries(
      registry.items.map(({ name }) => [name, installCommand(name)])
    );
    expect(documented).toEqual(expected);
  });

  it("installs from GitHub and never overwrites without asking", () => {
    expect(installCommand("score-delta")).toBe(
      "pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/score-delta"
    );
    expect(installCommand("score-delta")).not.toContain("--overwrite");
  });

  it("uses the shadcn version this repository builds with", () => {
    expect(packageJson.devDependencies.shadcn).toBe(`^${SHADCN_VERSION}`);
  });

  it.each(["app/docs/content.tsx", "components/docs/landing/hero.tsx"])(
    "%s has no localhost registry address",
    (file) => {
      expect(readFileSync(file, "utf8")).not.toContain("localhost:3000/r");
    }
  );
});
