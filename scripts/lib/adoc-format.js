/**
 * Formats AsciiDoc text. Prettier does not support AsciiDoc, so this covers the
 * basics: line endings, spaces at the end of a line, repeated blank lines, and
 * the end of the file. It keeps repeated blank lines inside every delimited
 * block, because some blocks show them, such as a code listing or a verse.
 * Spaces at the end of a line never show, because Asciidoctor drops them.
 */

/** A line that starts a block, and that the same line ends. */
const BLOCK_DELIMITER = /^(--|([-.+/=*_])\2{3,}|[|,:!]={3,}|`{3,}.*)$/;

/** A fenced block opens with a language name, but closes without one. */
const FENCE = /^`{3,}/;

/**
 * @param {string} text the content of an AsciiDoc file
 * @returns {string} the formatted content
 */
export function formatAdoc(text) {
  /** @type {string[]} */
  const result = [];
  /** @type {string | undefined} */
  let closing;

  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.trimEnd();
    if (closing === undefined) {
      const previousLine = result.at(-1) ?? "";
      if (line === "" && previousLine === "") {
        continue;
      }
      if (BLOCK_DELIMITER.test(line)) {
        closing = FENCE.exec(line)?.[0] ?? line;
      }
    } else if (line === closing) {
      closing = undefined;
    }
    result.push(line);
  }

  while (result.at(-1) === "") {
    result.pop();
  }
  return result.length === 0 ? "" : `${result.join("\n")}\n`;
}
