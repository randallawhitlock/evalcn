import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname, "../../registry/evalcn/ui");

/** Optional properties whose type leaves out `undefined`, as "file:line name". */
function withoutUndefined(file: string, source: string): string[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isPropertySignature(node) && node.questionToken && node.type) {
      const members = ts.isUnionTypeNode(node.type) ? node.type.types : [node.type];
      // A `never` property belongs to another mode. `unknown` already includes undefined.
      const allowed = members.some((member) =>
        [
          ts.SyntaxKind.UndefinedKeyword,
          ts.SyntaxKind.NeverKeyword,
          ts.SyntaxKind.UnknownKeyword,
        ].includes(member.kind)
      );
      if (!allowed) {
        const { line } = tree.getLineAndCharacterOfPosition(node.getStart());
        found.push(`${file}:${line + 1} ${node.name.getText()}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

// With exactOptionalPropertyTypes on, `label={maybeUndefined}` only compiles
// when the property's type names undefined.
describe("optional properties of installed files", () => {
  it("accept undefined", () => {
    const missing = readdirSync(DIR)
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) => withoutUndefined(file, readFileSync(join(DIR, file), "utf8")));
    expect(missing).toEqual([]);
  });

  it("are reported when they don't", () => {
    const source = "type A = {\n  a?: string;\n  b?: string | undefined;\n  c?: never;\n  d?: () => void;\n};";
    expect(withoutUndefined("a.ts", source)).toEqual(["a.ts:2 a", "a.ts:5 d"]);
  });
});
