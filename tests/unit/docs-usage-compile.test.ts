import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { componentDocs } from "../../app/docs/content";

const root = path.resolve(__dirname, "../..");

// Compiles a docs usage example as a consumer would, with the registry file standing in for the installed one.
function diagnose(code: string): string[] {
  const virtualFile = path.join(root, "tests/unit/__docs_usage__.tsx");
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2017,
    lib: ["lib.dom.d.ts", "lib.esnext.d.ts"],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    esModuleInterop: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    isolatedModules: true,
    baseUrl: root,
    paths: { "@/components/evalcn/*": ["registry/evalcn/ui/*"], "@/*": ["./*"] },
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  const getSourceFile = host.getSourceFile.bind(host);
  host.fileExists = (file) => file === virtualFile || fileExists(file);
  host.readFile = (file) => (file === virtualFile ? code : readFile(file));
  host.getSourceFile = (file, languageVersion, onError, shouldCreate) =>
    file === virtualFile
      ? ts.createSourceFile(file, code, languageVersion, true, ts.ScriptKind.TSX)
      : getSourceFile(file, languageVersion, onError, shouldCreate);
  const program = ts.createProgram([virtualFile], options, host);
  const source = program.getSourceFile(virtualFile);
  return ts
    .getPreEmitDiagnostics(program, source)
    .filter((d) => d.file?.fileName === virtualFile)
    .map((d) => `TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
}

describe("docs usage examples", () => {
  it("compiles the Rubric Builder usage example against the installed file", () => {
    expect(diagnose(componentDocs["rubric-builder"].usage.code)).toEqual([]);
  }, 60_000);

  it("catches an example that imports something the file doesn't export", () => {
    const bad = `import { Nope } from "@/components/evalcn/rubric-builder";\nexport const x = Nope;\n`;
    expect(diagnose(bad)).not.toEqual([]);
  }, 60_000);
});
