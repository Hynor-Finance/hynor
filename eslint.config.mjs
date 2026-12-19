import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The API is its own package, with its own tsconfig and toolchain.
    "api/**",
    // Código em transição para a plataforma (F1), com toolchain próprio.
    // `vercel build` output, generated locally when reproducing a deploy.
    ".vercel/**",
  ]),
]);

export default eslintConfig;
