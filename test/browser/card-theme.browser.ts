/**
 * Tests that the card uses the colors of the dashboard's theme: light, dark, or
 * one that a user made.
 */
import { expect, it } from "vitest";

import type { PrecipitationCard } from "../../src/precipitation-card";
import {
  THEMES,
  type ThemeName,
  applyTheme,
  findOne,
  placeCard,
  useDashboard,
} from "./dashboard";

/** Red, green, blue, and opacity, from 0 to 255. */
type Channels = readonly number[];

/** Paints a color, because the browser writes the same one in several ways. */
function channelsOf(color: string): Channels {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("The browser cannot draw.");
  }
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  return [...context.getImageData(0, 0, 1, 1).data];
}

type ColorProperty = "color" | "backgroundColor" | "borderBottomColor";

function paintedColor(
  card: PrecipitationCard,
  selector: string,
  property: ColorProperty,
): Channels {
  return channelsOf(getComputedStyle(findOne(card, selector))[property]);
}

const FELL = ".plot.snow .bar.observed";
const FORECAST = ".plot.snow .bar.expected";

const USES: readonly (readonly [
  selector: string,
  property: ColorProperty,
  variable: keyof (typeof THEMES)[ThemeName],
])[] = [
  [FELL, "backgroundColor", "--teal-color"],
  [".plot.rain .bar.observed", "backgroundColor", "--blue-color"],
  [".plot.snow", "borderBottomColor", "--secondary-text-color"],
  [".value", "color", "--primary-text-color"],
  [".equivalent span", "color", "--secondary-text-color"],
  [".panel-title", "color", "--primary-text-color"],
  [".axis-labels span", "color", "--secondary-text-color"],
  [".day.selected", "backgroundColor", "--divider-color"],
  [".day.today .day-of-month", "backgroundColor", "--primary-color"],
  [".day.today .day-of-month", "color", "--text-primary-color"],
  [".days .temperature", "color", "--secondary-text-color"],
  [".axis .temperature", "color", "--secondary-text-color"],
  [".readout .title", "color", "--primary-text-color"],
  [".readout .name", "color", "--secondary-text-color"],
  [".readout .snow .mark", "backgroundColor", "--teal-color"],
  [".readout .rain .mark", "backgroundColor", "--blue-color"],
  [".readout .high-and-low .name", "color", "--secondary-text-color"],
  [".verdict", "color", "--primary-text-color"],
  [".fact dt", "color", "--secondary-text-color"],
  [".refresh", "color", "--primary-text-color"],
  [".refresh", "borderBottomColor", "--divider-color"],
];

useDashboard();

it.each(["light", "dark", "custom"] as const)(
  "uses the colors of the %s theme",
  async (theme) => {
    const card = await placeCard({ width: 500 });
    applyTheme(theme);

    for (const [selector, property, variable] of USES) {
      const expected = channelsOf(THEMES[theme][variable]);
      const painted = paintedColor(card, selector, property);
      expect(painted, `${property} of ${selector}`).toEqual(expected);
    }
  },
);

it.each(["light", "dark", "custom"] as const)(
  "draws the forecast halfway to the background of the %s theme",
  async (theme) => {
    const card = await placeCard({ width: 500 });
    applyTheme(theme);

    const fell = paintedColor(card, FELL, "backgroundColor");
    const background = channelsOf(THEMES[theme]["--card-background-color"]);
    const forecast = paintedColor(card, FORECAST, "backgroundColor");
    const distances = forecast.map((channel, index) => {
      const middle = ((fell[index] ?? 0) + (background[index] ?? 0)) / 2;
      return Math.abs(channel - middle);
    });
    expect(Math.max(...distances)).toBeLessThanOrEqual(1);
  },
);
