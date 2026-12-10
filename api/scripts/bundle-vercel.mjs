/**
 * Bundles the compiled API (`dist/`, from tsc) into one ESM file for the Vercel
 * Function (`vercel.js`). The Vercel runtime's module loader refuses CommonJS
 * packages that `require()` ESM ones (`@nestjs/throttler` → `@nestjs/common`
 * 12); bundled, those imports are resolved here, not at run time.
 *
 * Bundles tsc's output, not the TypeScript: Nest's dependency injection reads
 * the decorator metadata tsc emits, which esbuild cannot produce.
 *
 * The output sits two levels below `api/` so the migrations path in
 * `db/database.ts` (`../../drizzle`) still lands on `api/drizzle`.
 */

import { build } from "esbuild";

await build({
  entryPoints: ["dist/vercel.js"],
  outfile: "build/vercel/handler.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  // Optional packages Nest and pg load only if installed (inside try/catch).
  external: [
    "@nestjs/microservices",
    "@nestjs/microservices/*",
    "@nestjs/websockets",
    "@nestjs/websockets/*",
    "@nestjs/platform-socket.io",
    "class-transformer",
    "class-transformer/*",
    "class-validator",
    "@fastify/*",
    "pg-native",
  ],
  // CommonJS dependencies inside an ESM bundle still call `require` for Node built-ins.
  banner: {
    js: 'import { createRequire as __hynorCreateRequire } from "node:module"; const require = __hynorCreateRequire(import.meta.url);',
  },
  logLevel: "warning",
});
