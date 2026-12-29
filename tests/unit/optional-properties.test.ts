import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname, "../../registry/evalcn/ui");

// What the helpers return. An absent key there is left out, never undefined, so
// the type says so. PairwiseDecision's rationale is the exception.
const OUTPUTS = new Set([
  "AnswerIssue",
  "ConfidenceRatingDecision",
  "PairwiseDecision",
  "RubricIssue",
  "RubricRevisionChange",
  "RubricScorerDecision",
]);

/** Optional properties whose type leaves out `undefined`, as "file:line name". */
function withoutUndefined(file: string, source: string): string[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
      OUTPUTS.has(node.name.text)
    ) {
      return;
    }
    if (ts.isPropertySignature(node) && node.questionToken && node.type) {
      const members = ts.isUnionTypeNode(node.type) ? node.type.types : [node.type];
      // `unknown` already includes undefined. `never` is reported, because with
      // exactOptionalPropertyTypes on, a union marked `?: never` accepts
      // combinations it should reject. `?: undefined` doesn't.
      const allowed = members.some((member) =>
        [
          ts.SyntaxKind.UndefinedKeyword,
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
  it("accept undefined, apart from what the helpers return", () => {
    const missing = readdirSync(DIR)
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) => withoutUndefined(file, readFileSync(join(DIR, file), "utf8")));
    expect(missing).toEqual([]);
  });

  it("are reported when they don't", () => {
    const source = "type A = {\n  a?: string;\n  b?: string | undefined;\n  c?: never;\n  d?: unknown;\n};";
    expect(withoutUndefined("a.ts", source)).toEqual(["a.ts:2 a", "a.ts:4 c"]);
  });
});
