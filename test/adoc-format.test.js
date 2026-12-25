/** Tests the AsciiDoc formatter that the documentation check uses. */
import { convert } from "@asciidoctor/core";
import { describe, expect, it } from "vitest";

import { formatAdoc } from "../scripts/lib/adoc-format.js";

describe("formatAdoc", () => {
  it.each([
    ["spaces at the end of a line", "= Title  \ntext\t\n", "= Title\ntext\n"],
    ["Windows line endings", "= Title\r\n\r\ntext\r\n", "= Title\n\ntext\n"],
    ["repeated blank lines", "one\n\n\n\ntwo\n", "one\n\ntwo\n"],
    ["blank lines at the start", "\n\n= Title\n", "= Title\n"],
    ["blank lines at the end", "text\n\n\n", "text\n"],
    ["a missing final newline", "text", "text\n"],
    ["an empty file", "\n\n", ""],
  ])("fixes %s", (_name, before, after) => {
    expect(formatAdoc(before)).toBe(after);
  });

  it.each([
    ["a listing", "----\na\n\n\nb\n----\n"],
    ["a literal block", "....\na\n\n\nb\n....\n"],
    ["a fenced block", "```shell\na\n\n\nb\n```\n"],
    ["a listing that contains another delimiter", "----\n....\n\n\n----\n"],
  ])("keeps the blank lines in %s", (_name, text) => {
    expect(formatAdoc(text)).toBe(text);
  });

  // Asciidoctor drops the spaces at the end of a line in every block, so the
  // formatter can remove them. Blank lines show in some blocks, so they stay.
  it.each([
    ["spaces in a listing", "----\na   \n  b\t\n----\n"],
    ["spaces in a literal block", "....\na   \nb\n....\n"],
    ["spaces after a hard line break", "one +   \ntwo\n"],
    ["blank lines in a listing", "----\na\n\n\nb\n----\n"],
    ["blank lines in a source open block", "[source]\n--\na\n\n\nb\n--\n"],
    ["blank lines in a verse", "[verse]\n____\na\n\n\nb\n____\n"],
    ["blank lines in a table", '[cols="1l"]\n|===\n|a\n\n\nb\n|===\n'],
    ["blank lines between paragraphs", "one\n\n\n\ntwo\n"],
  ])("does not change the converted document for %s", async (_name, text) => {
    const before = await convert(text);
    const after = await convert(formatAdoc(text));

    expect(after).toBe(before);
  });

  it("removes repeated blank lines again after a block ends", () => {
    expect(formatAdoc("----\na\n----\n\n\nb\n")).toBe("----\na\n----\n\nb\n");
  });
});
