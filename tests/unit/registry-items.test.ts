import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";

import { describe, expect, it } from "vitest";

interface RegistryFile {
  path: string;
  type: string;
  target: string;
}

interface RegistryItem {
  name: string;
  type: string;
  dependencies?: string[];
  registryDependencies?: string[];
  meta?: { since?: string };
  cssVars?: Record<string, Record<string, string>>;
  files: RegistryFile[];
}

const root = resolve(__dirname, "../..");
const registry = JSON.parse(readFileSync(resolve(root, "registry.json"), "utf8")) as {
  items: RegistryItem[];
};

const SINCE: Record<string, string> = {
  "pairwise-compare": "0.1.0",
  "rubric-scorer": "0.2.0",
  "review-queue": "0.3.0",
  "human-review-workbench": "0.3.0",
  "eval-matrix": "0.4.0",
  "model-leaderboard": "0.4.0",
  "span-annotator": "0.5.0",
  "score-delta": "0.6.0",
  "expected-actual": "0.6.0",
  "confidence-rating": "0.7.0",
  "rubric-builder": "0.7.0",
  "eval-run-summary": "0.8.0",
};

describe("registry.json items", () => {
  it("lists exactly the expected items, the block right after review-queue", () => {
    expect(registry.items.map((item) => item.name)).toEqual([
      "pairwise-compare",
      "rubric-scorer",
      "review-queue",
      "human-review-workbench",
      "eval-matrix",
      "model-leaderboard",
      "span-annotator",
      "score-delta",
      "expected-actual",
      "confidence-rating",
      "rubric-builder",
      "eval-run-summary",
    ]);
  });

  it("resolves every relative import of an item's files inside that item", () => {
    for (const item of registry.items) {
      const own = new Set(item.files.map((file) => file.path));
      for (const file of item.files) {
        const source = readFileSync(resolve(root, file.path), "utf8");
        const specifiers = [...source.matchAll(/\bfrom\s*["'](\.\/[^"']+)["']/g)].map(
          (match) => match[1],
        );
        for (const specifier of specifiers) {
          const base = `registry/evalcn/ui/${specifier.slice(2)}`;
          const found = [`${base}.ts`, `${base}.tsx`].filter((candidate) =>
            own.has(candidate),
          );
          expect(
            found.length,
            `${item.name}: ${file.path} imports ${specifier}, which is not in the item's files`,
          ).toBe(1);
        }
      }
    }
  });

  it("imports only react, the utils alias, its own files and declared dependencies", () => {
    for (const item of registry.items) {
      const allowed = new Set([
        "react",
        "@/lib/utils",
        // "diff@^9" -> "diff"
        ...(item.dependencies ?? []).map((spec) => spec.replace(/(?!^)@.*$/, "")),
      ]);
      for (const file of item.files) {
        const source = readFileSync(resolve(root, file.path), "utf8");
        for (const [, specifier] of source.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
          // The test above checks relative imports.
          if (specifier.startsWith("./")) continue;
          expect(allowed, `${item.name}: ${file.path} imports ${specifier}`).toContain(specifier);
        }
      }
    }
  });

  it("gives every item a meta.since version", () => {
    for (const item of registry.items) {
      expect(item.meta?.since, item.name).toMatch(/^\d+\.\d+\.\d+$/);
      expect(item.meta?.since, item.name).toBe(SINCE[item.name]);
    }
  });

  it("installs every file under @components/evalcn/ with the file's own name", () => {
    for (const item of registry.items) {
      for (const file of item.files) {
        expect(file.target, `${item.name}: ${file.path}`).toBe(
          `@components/evalcn/${basename(file.path)}`,
        );
      }
    }
  });

  it("lists the block as a registry:block with the diff dependency", () => {
    const block = registry.items.find((item) => item.name === "human-review-workbench");
    expect(block?.type).toBe("registry:block");
    expect(block?.dependencies).toEqual(["diff@^9.0.0"]);
    expect(block?.registryDependencies).toEqual(["utils"]);
    expect(block?.files.map((file) => basename(file.path))).toEqual([
      "human-review-workbench.tsx",
      "review-queue.tsx",
      "review-queue-state.ts",
      "pairwise-compare.tsx",
      "rubric-scorer.tsx",
      "rubric-scorer-scoring.ts",
    ]);
    for (const file of block?.files ?? []) {
      expect(file.type).toBe("registry:component");
    }
  });

  it("gives the block the dependencies of every item whose files it carries", () => {
    const block = registry.items.find((item) => item.name === "human-review-workbench");
    const blockPaths = new Set(block?.files.map((file) => file.path));
    const carried = registry.items.filter(
      (item) => item !== block && item.files.some((file) => blockPaths.has(file.path)),
    );
    expect(carried.map((item) => item.name)).toEqual([
      "pairwise-compare",
      "rubric-scorer",
      "review-queue",
      // Rubric Builder carries the same two Rubric Scorer files, and needs nothing more.
      "rubric-builder",
    ]);
    for (const item of carried) {
      for (const dependency of item.dependencies ?? []) {
        expect(block?.dependencies, `${item.name} needs ${dependency}`).toContain(dependency);
      }
      for (const dependency of item.registryDependencies ?? []) {
        expect(block?.registryDependencies, `${item.name} needs ${dependency}`).toContain(
          dependency,
        );
      }
    }
  });

  it("installs Rubric Builder with Rubric Scorer's two files, unchanged and at their own paths", () => {
    const block = registry.items.find((item) => item.name === "rubric-builder");
    const scorer = registry.items.find((item) => item.name === "rubric-scorer");
    expect(block?.type).toBe("registry:block");
    expect(block?.dependencies).toEqual([]);
    expect(block?.registryDependencies).toEqual(["utils"]);
    expect(block?.files.map((file) => basename(file.path))).toEqual([
      "rubric-builder.tsx",
      "rubric-builder-state.ts",
      "rubric-scorer.tsx",
      "rubric-scorer-scoring.ts",
    ]);
    for (const file of scorer?.files ?? []) {
      expect(block?.files, file.path).toContainEqual(file);
    }
  });

  it("installs Eval Run Summary with Score Delta's files and the same colors", () => {
    const block = registry.items.find((item) => item.name === "eval-run-summary");
    const scoreDelta = registry.items.find((item) => item.name === "score-delta");
    expect(block?.type).toBe("registry:block");
    expect(block?.dependencies).toEqual([]);
    expect(block?.registryDependencies).toEqual(["utils"]);
    expect(block?.files.map((file) => basename(file.path))).toEqual([
      "eval-run-summary.tsx",
      "eval-run-summary-state.ts",
      "score-delta.tsx",
      "score-delta-state.ts",
    ]);
    expect(block?.cssVars).toBeDefined();
    expect(block?.cssVars).toEqual(scoreDelta?.cssVars);
  });
});
