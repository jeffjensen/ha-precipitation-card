/**
 * Tests that loading the bundle's entry point registers the card once, even
 * when a dashboard loads the file twice.
 */
import { beforeEach, expect, it, vi } from "vitest";

import { version } from "../package.json";
import { CARD_NAME, CARD_TAG } from "../src/constants";

const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

beforeEach(() => {
  vi.resetModules();
});

it("registers the card once, and keeps the entries of other cards", async () => {
  const other = {
    type: "other-card",
    name: "Other",
    description: "",
    documentationURL: "",
  };
  window.customCards = [other];

  await import("../src/ha-precipitation-card");
  vi.resetModules();
  await import("../src/ha-precipitation-card");

  expect(customElements.get(CARD_TAG)).toBeDefined();
  expect(window.customCards).toHaveLength(2);
  expect(window.customCards[0]).toBe(other);
  expect(window.customCards[1]).toMatchObject({
    type: CARD_TAG,
    name: CARD_NAME,
  });
  expect(info).toHaveBeenCalledExactlyOnceWith(`${CARD_TAG} ${version}`);
});
