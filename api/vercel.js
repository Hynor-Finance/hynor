// Entrypoint of the API service on Vercel (`vercel.json`). It must exist
// before the build, so it re-exports the bundle `npm run build:vercel` makes.
export { default } from "./build/vercel/handler.mjs";
