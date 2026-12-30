/**
 * Takes the pictures of the card for `README.md`. Each one replaces the old one
 * only when someone could see a difference, so Git shows which ones to commit.
 * A new version of the browser alone usually changes no file.
 */
import { expect, it, vi } from "vitest";

import { SAMPLE_READINGS, createWeather } from "../sample-readings";
import {
  type ThemeName,
  applyTheme,
  placeCard,
  useDashboard,
} from "./dashboard";

interface Picture {
  readonly name: string;
  readonly theme: ThemeName;
  readonly options: Readonly<Record<string, unknown>>;
}

/** The options are those of the examples in `README.md`. */
const PICTURES: readonly Picture[] = [
  { name: "card-light", theme: "light", options: {} },
  { name: "card-dark", theme: "dark", options: {} },
  { name: "card-weather", theme: "light", options: { show_watering: false } },
  {
    name: "card-watering",
    theme: "light",
    options: { title: "Watering", show_rain: false, show_snow: false },
  },
];

/** 14:17 at the airport: a real card seldom loads the weather on the hour. */
const LOADED_AT = new Date("2026-12-25T19:17:00Z");

useDashboard();

it.each(PICTURES)("takes the picture $name", async (picture) => {
  const { name, theme, options } = picture;
  vi.setSystemTime(LOADED_AT);
  applyTheme(theme);
  const card = await placeCard({ width: 460, options });
  card.weather = { ...createWeather(SAMPLE_READINGS), loadedAt: LOADED_AT };
  await card.updateComplete;

  const column = card.parentElement;
  if (!column) {
    throw new Error("The card is not on the dashboard.");
  }
  // Shows some of the dashboard around the card.
  column.style.padding = "12px";
  await expect(column).toMatchScreenshot(name);
});
