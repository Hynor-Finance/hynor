/**
 * Downloads the Satoshi font from Fontshare into `public/fonts/`, once.
 *
 * Why not commit the file: Satoshi's license (ITF Free Font License) allows
 * self-hosting it on your own server but forbids redistributing it through a
 * repository — each install must get its own copy from Fontshare. So every
 * build fetches it here, and from then on the dashboard serves it itself: no
 * browser ever talks to a font CDN, and the install stays offline.
 *
 * Runs before `next build` and `next dev`. If the download fails the build
 * goes on and the interface falls back to Inter, which is bundled.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TARGET = join(ROOT, "public", "fonts", "Satoshi-Variable.woff2");
const SOURCE = "https://api.fontshare.com/v2/fonts/download/satoshi";
const ENTRY = "Satoshi_Complete/Fonts/WEB/fonts/Satoshi-Variable.woff2";

function warn(message) {
  console.warn(`[fonts] ${message} O painel usa a Inter no lugar da Satoshi.`);
}

async function main() {
  if (existsSync(TARGET) && !process.argv.includes("--force")) return;

  let archive;
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return warn(`Fontshare respondeu ${response.status}.`);
    archive = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    return warn(`Não foi possível baixar a fonte (${error instanceof Error ? error.message : error}).`);
  }

  const work = mkdtempSync(join(tmpdir(), "hynor-fonts-"));
  try {
    const zip = join(work, "satoshi.zip");
    writeFileSync(zip, archive);
    const unzip = spawnSync("unzip", ["-p", zip, ENTRY], { maxBuffer: 16 * 1024 * 1024 });
    // woff2 files start with "wOF2".
    if (unzip.status !== 0 || unzip.stdout.subarray(0, 4).toString("latin1") !== "wOF2") {
      return warn("O pacote da Fontshare mudou de formato.");
    }
    mkdirSync(dirname(TARGET), { recursive: true });
    writeFileSync(TARGET, unzip.stdout);
    console.log("[fonts] Satoshi baixada da Fontshare para public/fonts/.");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

await main();
