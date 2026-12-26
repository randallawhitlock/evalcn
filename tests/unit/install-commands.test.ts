import { readFileSync } from "node:fs";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { componentDocs } from "@/app/docs/content";
import {
  installCommand,
  NAMESPACE,
  namespaceCommand,
  RELEASE_TAG,
  REPOSITORY,
  SHADCN_VERSION,
} from "@/components/docs/install";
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

  it.each(Object.entries(componentDocs))(
    "%s pins its own address in the install note",
    (slug, doc) => {
      const note = renderToStaticMarkup(
        createElement(Fragment, null, doc.install.note)
      );
      expect(note).toContain(`${REPOSITORY}/${slug}#${RELEASE_TAG}`);
    }
  );

  it("installs from GitHub and never overwrites without asking", () => {
    expect(installCommand("score-delta")).toBe(
      "pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/score-delta"
    );
    expect(installCommand("score-delta")).not.toContain("--overwrite");
  });

  it("uses the shadcn version this repository builds with", () => {
    expect(packageJson.devDependencies.shadcn).toBe(`^${SHADCN_VERSION}`);
  });

  it("smoke-tests the same addresses and shadcn version that the docs name", () => {
    const script = readFileSync("scripts/smoke-install.sh", "utf8");
    expect(script).toContain(`readonly GITHUB_REPO="${REPOSITORY}"`);
    expect(script).toContain(`readonly NAMESPACE="${NAMESPACE}"`);
    expect(script).toContain(`readonly SHADCN_VERSION="${SHADCN_VERSION}"`);
  });

  it.each(["app/docs/content.tsx", "components/docs/landing/hero.tsx"])(
    "%s has no localhost registry address",
    (file) => {
      expect(readFileSync(file, "utf8")).not.toContain("localhost:3000/r");
    }
  );
});

describe("README", () => {
  const readme = readFileSync("README.md", "utf8");

  it("has the install command of every registry item", () => {
    const missing = registry.items
      .map(({ name }) => name)
      .filter((name) => !readme.includes(`\`${installCommand(name)}\``));
    expect(missing).toEqual([]);
  });

  it("shows the install command, and how to pin the current release", () => {
    const command = installCommand("pairwise-compare");
    expect(readme).toContain(`\n${command}\n`);
    expect(readme).toContain(`\n${command}#${RELEASE_TAG}\n`);
  });

  it("shows how to set up the short name, and how to install with it", () => {
    expect(namespaceCommand()).toBe(
      'pnpm dlx shadcn@4.24.0 registry add "@evalcn=https://evalcn.vercel.app/r/{name}.json"'
    );
    expect(readme).toContain(`\n${namespaceCommand()}\n`);
    expect(readme).toContain(
      `\npnpm dlx shadcn@${SHADCN_VERSION} add ${NAMESPACE}/pairwise-compare\n`
    );
  });

  it("has no localhost registry address", () => {
    expect(readme).not.toContain("localhost:3000/r");
  });
});

describe("release version", () => {
  it("is the same in package.json as in the pinned tag", () => {
    expect(packageJson.version).toBe(RELEASE_TAG.replace(/^v/, ""));
  });

  it("is the newest version in the changelog", () => {
    const [, newest] = /^## (\d\S*)/m.exec(readFileSync("CHANGELOG.md", "utf8")) ?? [];
    expect(newest).toBe(packageJson.version);
  });
});

describe("CONTRIBUTING", () => {
  it("uses the shadcn version that the docs name", () => {
    expect(readFileSync("CONTRIBUTING.md", "utf8")).toContain(`shadcn@${SHADCN_VERSION} add`);
  });
});
