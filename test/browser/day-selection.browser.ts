/**
 * Tests how the user chooses a day on a laptop: with the mouse, the keyboard,
 * or a finger on the screen.
 */
import { expect, it } from "vitest";
import { commands, userEvent } from "vitest/browser";

import type { PrecipitationCard } from "../../src/precipitation-card";
import {
  THEMES,
  expectDay,
  findOne,
  placeCard,
  useDashboard,
  useMouse,
} from "./dashboard";

const TODAY = "Today, Fri, Dec 25";

function focusedDay(card: PrecipitationCard): Element | null {
  return card.shadowRoot?.activeElement ?? null;
}

useDashboard();
useMouse();

it("describes the day under the mouse, and today when it leaves", async () => {
  const card = await placeCard({ width: 500 });
  await expectDay(card, TODAY);

  await userEvent.hover(findOne(card, ".day:nth-child(4)"));
  await expectDay(card, "Fri, Dec 18");

  await userEvent.hover(findOne(card, ".watering"));
  await expectDay(card, TODAY);
});

it.each([".watering", ".day:nth-child(10)"])(
  "keeps the day that a finger taps while the mouse rests on %s",
  async (restingPlace) => {
    const card = await placeCard({ width: 500 });
    await userEvent.hover(findOne(card, restingPlace));

    await commands.tap(".day:nth-child(4)");
    // The browser reports the resting mouse only after the tap.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expectDay(card, "Fri, Dec 18");

    await commands.tap(".verdict");
    await expectDay(card, TODAY);
  },
);

it("has one stop of the Tab key in the chart, and the arrow keys move inside", async () => {
  const card = await placeCard({ width: 500 });
  const before = document.createElement("button");
  // Something to focus after the card, so that the focus stays on the page.
  const after = document.createElement("button");
  document.body.prepend(before);
  document.body.append(after);

  before.focus();
  await userEvent.tab();
  expect(focusedDay(card)).toBe(findOne(card, ".day.today"));

  await userEvent.keyboard("{ArrowLeft}");
  await expectDay(card, "Thu, Dec 24");

  // The next stop is a link below the chart, or what follows the card: Safari
  // leaves out links.
  await userEvent.tab();
  expect(focusedDay(card)?.closest(".days") ?? null).toBeNull();

  await userEvent.tab({ shift: true });
  expect(focusedDay(card)).toBe(findOne(card, ".day.selected"));
});

it("outlines the chosen day for the keyboard, but not for the mouse", async () => {
  const card = await placeCard({ width: 500 });
  const day = findOne(card, ".day:nth-child(4)");

  await userEvent.click(day);
  expect(focusedDay(card)).toBe(day);
  expect(getComputedStyle(day).outlineStyle).toBe("none");

  await userEvent.keyboard("{ArrowRight}");
  const next = getComputedStyle(findOne(card, ".day:nth-child(5)"));
  expect(next.outlineStyle).toBe("solid");
  expect(next.outlineWidth).toBe("2px");
  const probe = document.createElement("i");
  probe.style.color = THEMES.light["--primary-color"];
  document.body.append(probe);
  expect(next.outlineColor).toBe(getComputedStyle(probe).color);
});
