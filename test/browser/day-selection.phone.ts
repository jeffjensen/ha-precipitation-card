/**
 * Tests how the user chooses a day with a finger, on a phone.
 */
import { it } from "vitest";
import { commands } from "vitest/browser";

import { expectDay, placeCard, useDashboard } from "./dashboard";

useDashboard();

it("keeps the day that a finger taps, until it taps elsewhere", async () => {
  const card = await placeCard({ width: 360 });

  await commands.tap(".day:nth-child(4)");
  await expectDay(card, "Fri, Dec 18");
  await commands.tap(".day:nth-child(5)");
  await expectDay(card, "Sat, Dec 19");

  await commands.tap(".watering");
  await expectDay(card, "Today, Fri, Dec 25");
});
