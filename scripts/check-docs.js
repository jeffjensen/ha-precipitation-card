/**
 * Checks every AsciiDoc file: the format, and that Asciidoctor converts it
 * without a warning. With `--write`, it fixes the format instead.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { LoggerManager, MemoryLogger, convert } from "@asciidoctor/core";

import { formatAdoc } from "./lib/adoc-format.js";

const write = process.argv.includes("--write");

// Git lists the files, so created and ignored folders are left out. Without -z,
// it would escape the letters outside ASCII in a name.
const listed = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.adoc"],
  { encoding: "utf8" },
).split("\0");

// Git still lists a deleted file until someone stages the change.
const files = listed.filter((file) => existsSync(file));

/** @type {string[]} */
const problems = [];

if (files.length === 0) {
  problems.push("Found no AsciiDoc files to check.");
}

for (const file of files) {
  const text = readFileSync(file, "utf8");
  const formatted = formatAdoc(text);
  if (text !== formatted) {
    if (write) {
      writeFileSync(file, formatted);
      console.log(`${file}: formatted`);
    } else {
      problems.push(`${file}: run "npm run format" to fix the format`);
    }
  }

  const logger = new MemoryLogger();
  LoggerManager.logger = logger;
  await convert(formatted, { safe: "safe", standalone: true });
  for (const entry of logger.getMessages()) {
    problems.push(`${file}: ${entry.getSeverity()}: ${entry.getText()}`);
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Checked ${String(files.length)} AsciiDoc file(s).`);
}
