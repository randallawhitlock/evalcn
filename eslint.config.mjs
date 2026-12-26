import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const eslintConfig = [
  {
    // Build output, generated files and dependencies. Everything else,
    // including registry/, fixtures/, tests/ and config files, is linted.
    ignores: [
      ".next/**",
      "out/**",
      "public/r/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "blob-report/**",
      "next-env.d.ts",
      "node_modules/**",
    ],
  },
  ...coreWebVitals,
  ...typescript,
];

export default eslintConfig;
