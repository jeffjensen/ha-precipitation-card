/**
 * Builds the card into one JavaScript file, and checks that the file can load
 * by itself. The Marketplace expects the file to have the repository's name.
 */
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { basename } from "node:path";

import { build } from "esbuild";

/** The oldest browsers of `README.md`. */
const OLDEST_BROWSERS = ["chrome85", "safari15.4", "firefox98"];

const OUT_DIR = "dist";
const OUT_FILE = `${OUT_DIR}/ha-precipitation-card.js`;

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR);

const { metafile } = await build({
  entryPoints: ["src/ha-precipitation-card.ts"],
  outfile: OUT_FILE,
  bundle: true,
  format: "esm",
  target: OLDEST_BROWSERS,
  // Before version 91, Chrome fails at `f?.(...list)` when there is no `f`. The
  // card has no such call, so esbuild need not rewrite each `?.` for it.
  supported: { "optional-chain": true },
  minify: true,
  // Lit's license requires its notice to stay in the file.
  legalComments: "eof",
  metafile: true,
  logLevel: "warning",
});

const output = metafile.outputs[OUT_FILE];
if (!output) {
  throw new Error(`The build did not create ${OUT_FILE}.`);
}

const files = readdirSync(OUT_DIR);
if (files.length !== 1 || files[0] !== basename(OUT_FILE)) {
  throw new Error(`Expected only ${OUT_FILE}, but found: ${files.join(", ")}`);
}

if (output.imports.length > 0) {
  const paths = output.imports.map((item) => item.path).join(", ");
  throw new Error(`${OUT_FILE} must not import other files: ${paths}`);
}

console.log(`Built ${OUT_FILE} (${(output.bytes / 1024).toFixed(1)} KB).`);
