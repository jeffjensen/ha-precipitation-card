/**
 * Tests the card element the way a dashboard uses it: configure it, add it to
 * the page, and read what it shows.
 */
import { afterEach, describe, expect, it } from "vitest";

import { TEXT } from "../src/constants";
import type { CardConfig } from "../src/home-assistant";
import { PrecipitationCard } from "../src/precipitation-card";

// The browser creates only registered elements.
customElements.define("test-precipitation-card", PrecipitationCard);

function createCard(): PrecipitationCard {
  return new PrecipitationCard();
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("PrecipitationCard", () => {
  it("shows the note inside a Home Assistant card", async () => {
    const card = createCard();
    card.setConfig({ type: "custom:ha-precipitation-card" });
    document.body.append(card);
    await card.updateComplete;

    const content = card.shadowRoot?.querySelector("ha-card .content");
    expect(content?.textContent).toBe(TEXT.notReady);
  });

  it.each([undefined, null, "text", 5, []])(
    "rejects the configuration %j",
    (config) => {
      const card = createCard();

      expect(() => {
        card.setConfig(config as unknown as CardConfig);
      }).toThrow(TEXT.invalidConfig);
    },
  );

  it("tells the dashboard its size", () => {
    const card = createCard();

    expect(card.getCardSize()).toBe(3);
    expect(card.getGridOptions()).toEqual({ columns: 12, min_columns: 6 });
  });
});
