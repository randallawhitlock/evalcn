/**
 * Minimal types for the parts of jest-axe that the unit tests use.
 *
 * @types/jest-axe is deliberately not installed: it pulls in Jest's global
 * types, which clash with Vitest's, and an outdated copy of axe-core's types.
 * This file has no top-level import or export, so the declaration is ambient.
 */
declare module "jest-axe" {
  export interface AxeViolation {
    id: string;
    impact?: "minor" | "moderate" | "serious" | "critical" | null;
    description: string;
    help: string;
    helpUrl: string;
    nodes: ReadonlyArray<{ html: string }>;
  }

  export interface AxeResults {
    violations: AxeViolation[];
  }

  export type JestAxe = (
    html: Element | string,
    options?: Record<string, unknown>
  ) => Promise<AxeResults>;

  export const axe: JestAxe;

  export function configureAxe(options?: Record<string, unknown>): JestAxe;

  export const toHaveNoViolations: {
    toHaveNoViolations(results?: Partial<AxeResults>): {
      pass: boolean;
      message(): string;
      actual: AxeViolation[];
    };
  };
}
