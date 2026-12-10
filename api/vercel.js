// Entrypoint of the API service on Vercel (`vercel.json`). It must exist
// before the build, so it re-exports what `npm run build` (tsc) produces.
export { default } from "./dist/vercel.js";
