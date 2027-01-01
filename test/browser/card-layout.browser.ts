/**
 * Tests the layout of the card on narrow and wide dashboards: what it shows,
 * and that no text overlaps another one.
 */
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import type { HourlyWeather, Readings } from "../../src/precipitation";
import type { PrecipitationCard } from "../../src/precipitation-card";
import { SAMPLE_NOW, SAMPLE_READINGS, createWeather } from "../sample-readings";
import {
  type CardSetup,
  findAll,
  findOne,
  placeCard,
  useDashboard,
  useMouse,
  visibleTexts,
} from "./dashboard";

const PHONE_WIDTH = 360;
const DESKTOP_WIDTH = 500;

const HOUR_MS = 3_600_000;
const MOST_DAYS = { days_back: 30, days_ahead: 14 };

/**
 * Rain and snow on every day of the longest chart, in extreme temperatures, so
 * that each column has the longest usual labels, such as `~14.2`, 104, and -13.
 */
function createWetReadings(): Readings {
  const start = Date.parse("2026-11-20T05:00:00Z");
  const hours = Array.from({ length: 60 * 24 }, (_, index): HourlyWeather => ({
    start: new Date(start + index * HOUR_MS),
    waterMm: 1.5 + (Math.floor(index / 24) % 5) / 10,
    temperatureC: index % 24 < 12 ? -25 : 40,
    kind: index % 24 < 12 ? "snow" : "rain",
  }));
  return {
    ...SAMPLE_READINGS,
    observedHours: hours.filter((hour) => hour.start < SAMPLE_NOW),
    measuredSnowCm: new Map(),
    forecastHours: hours,
  };
}

const WET_READINGS = createWetReadings();

interface PlacedText {
  readonly text: string;
  readonly box: DOMRect;
}

/** Finds each line of each visible text. */
function placedTexts(card: PrecipitationCard): PlacedText[] {
  const root = findOne(card, "ha-card");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: PlacedText[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.textContent?.trim() ?? "";
    const isVisible = node.parentElement?.checkVisibility({
      visibilityProperty: true,
    });
    if (text === "" || !isVisible) {
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    texts.push(...[...range.getClientRects()].map((box) => ({ text, box })));
  }
  return texts;
}

/** Finds the left edge of a part of a text. */
function leftOf(
  card: PrecipitationCard,
  selector: string,
  part: string,
): number {
  const walker = document.createTreeWalker(
    findOne(card, selector),
    NodeFilter.SHOW_TEXT,
  );
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const start = node.textContent?.indexOf(part) ?? -1;
    if (start >= 0) {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + part.length);
      return range.getBoundingClientRect().left;
    }
  }
  throw new Error(`The card has no text ${part} in ${selector}.`);
}

/** The box of a text has some empty space above and below the letters. */
const EMPTY_SPACE_PX = 3;
const ROUNDING_PX = 0.5;

function overlap({ box: a }: PlacedText, { box: b }: PlacedText): boolean {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > ROUNDING_PX && height > EMPTY_SPACE_PX;
}

function findLayoutProblems(card: PrecipitationCard): string[] {
  const frame = findOne(card, "ha-card").getBoundingClientRect();
  const texts = placedTexts(card);
  const outside = texts
    .filter(({ box }) => box.left < frame.left || box.right > frame.right)
    .map(({ text }) => `"${text}" is outside the card`);
  const overlapping = texts.flatMap((text, index) =>
    texts
      .slice(index + 1)
      .filter((other) => overlap(text, other))
      .map((other) => `"${text.text}" overlaps "${other.text}"`),
  );
  return [...outside, ...overlapping];
}

function heightOf(element: Element): number {
  return element.getBoundingClientRect().height;
}

useDashboard();
useMouse();

describe("The card on a dashboard", () => {
  const setups: Readonly<Record<string, Omit<CardSetup, "width">>> = {
    inches: { unit: "in" },
    metric: { unit: "mm" },
    "most days, inches": { unit: "in", options: MOST_DAYS },
    "most days, metric": { unit: "mm", options: MOST_DAYS },
    "right to left": { direction: "rtl" },
    "snow on top": { options: { top_chart: "snow" } },
    "no temperatures": { options: { show_temperatures: false } },
  };

  // At 440, every bar has room for its number, and at 550 also for a long one.
  // Without the temperatures, 440 and 550 are enough.
  it.each([215, 260, 320, PHONE_WIDTH, 440, DESKTOP_WIDTH, 550, 1100])(
    "keeps its texts apart and inside at a width of %i pixels",
    async (width) => {
      const problems: string[] = [];
      for (const [name, setup] of Object.entries(setups)) {
        for (const readings of [SAMPLE_READINGS, WET_READINGS]) {
          const card = await placeCard({ ...setup, width, readings });
          const found = findLayoutProblems(card);
          problems.push(...found.map((problem) => `${name}: ${problem}`));
          card.remove();
        }
      }
      expect(problems).toEqual([]);
    },
  );

  it.each([PHONE_WIDTH, DESKTOP_WIDTH])(
    "keeps its height while the mouse moves over the days at %i pixels",
    async (width) => {
      const card = await placeCard({ width });
      const height = heightOf(card);
      const titles = new Set<string>();
      for (const day of findAll(card, ".day")) {
        await userEvent.hover(day);
        await card.updateComplete;
        titles.add(findOne(card, ".readout .title").textContent);
        expect(heightOf(card)).toBe(height);
      }
      expect(titles.size).toBe(18);
    },
  );

  it.each([280, 320, PHONE_WIDTH, 440])(
    "keeps its height when yesterday still has a forecast at %i pixels",
    async (width) => {
      // The card has the weather of 14:00, and shows it the next morning.
      vi.setSystemTime(SAMPLE_NOW.getTime() + 19 * 3_600_000);
      const card = await placeCard({ width, options: { refresh_hours: 24 } });
      const height = heightOf(card);
      for (const day of findAll(card, ".day")) {
        await userEvent.hover(day);
        await card.updateComplete;
        expect(heightOf(card)).toBe(height);
      }
    },
  );

  it.each([
    {},
    { show_title: false },
    { show_location: false },
    { show_title: false, show_location: false },
    { show_temperatures: false },
    { show_snow: false },
    { show_snow: false, show_watering: false },
    { show_snow: false, show_rain: false },
  ])("tells the dashboard its height with %j", async (options) => {
    const card = await placeCard({ width: DESKTOP_WIDTH, options });

    // A row of a masonry view has about 50 pixels.
    const rows = heightOf(card) / 50;
    expect(Math.abs(rows - card.getCardSize())).toBeLessThan(0.6);
  });

  it("has a line above the summary only below the chart", async () => {
    const options = { show_snow: false, show_rain: false };
    const complete = await placeCard({ width: DESKTOP_WIDTH });
    const card = await placeCard({ width: DESKTOP_WIDTH, options });
    const lineAbove = (shown: PrecipitationCard) =>
      getComputedStyle(findOne(shown, ".watering")).borderTopWidth;

    expect(lineAbove(complete)).toBe("1px");
    expect(lineAbove(card)).toBe("0px");
    const place = findOne(card, ".place").getBoundingClientRect();
    const summary = findOne(card, ".watering-title").getBoundingClientRect();
    expect(summary.top - place.bottom).toBeCloseTo(12, 0);
    const texts = visibleTexts(card, ".verdict, .fact dt");
    expect(texts).toEqual(visibleTexts(complete, ".verdict, .fact dt"));
    expect(texts).toHaveLength(4);
  });

  it("has a button that a finger can hit without the link below it", async () => {
    const card = await placeCard({ width: PHONE_WIDTH });
    const button = findOne(card, ".refresh").getBoundingClientRect();
    const credits = findOne(card, ".credits").getBoundingClientRect();

    // The smallest target that the accessibility guidelines (WCAG 2.2) allow.
    expect(button.height).toBeGreaterThanOrEqual(24);
    expect(credits.top - button.bottom).toBeGreaterThanOrEqual(2);
  });

  it("shows the place close below the title", async () => {
    const card = await placeCard({ width: DESKTOP_WIDTH });
    const place = findOne(card, ".place").getBoundingClientRect();
    const frame = findOne(card, "ha-card").getBoundingClientRect();

    // The border, the space above the title, the title, and 4 pixels.
    expect(place.top - frame.top).toBeCloseTo(1 + 20 + 28.8 + 4, 0);
  });

  it("has the usual space above the place without a title", async () => {
    const options = { show_title: false };
    const card = await placeCard({ width: DESKTOP_WIDTH, options });
    const place = findOne(card, ".place").getBoundingClientRect();
    const frame = findOne(card, "ha-card").getBoundingClientRect();

    // The border, and the space around the content.
    expect(place.top - frame.top).toBeCloseTo(1 + 16, 0);
  });

  it("writes coordinates from left to right on a right-to-left page", async () => {
    const options = { location: { latitude: -33.95, longitude: 151.18 } };
    const card = await placeCard({
      width: DESKTOP_WIDTH,
      direction: "rtl",
      options,
    });
    card.weather = { ...createWeather(SAMPLE_READINGS), town: null };
    await card.updateComplete;

    const parts = ["33.95", "S", "151.18", "E"];
    const lefts = parts.map((part) => leftOf(card, ".place", part));
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
  });

  it.each(["Rancho Santa Margarita del Rio Grande, CA", null])(
    "has room for the place on a narrow card, such as %s",
    async (town) => {
      const problems: string[] = [];
      for (const direction of ["ltr", "rtl"] as const) {
        const options = { location: { latitude: -33.95, longitude: 151.18 } };
        const card = await placeCard({ width: 215, direction, options });
        card.weather = { ...createWeather(SAMPLE_READINGS), town };
        await card.updateComplete;
        problems.push(...findLayoutProblems(card));

        const texts = placedTexts(card);
        const place = texts.find(({ text }) => text.includes(town ?? "33.95"));
        expect(place, direction).toBeDefined();
      }
      expect(problems).toEqual([]);
    },
  );

  it("runs the days from right to left in a right-to-left language", async () => {
    const card = await placeCard({ width: DESKTOP_WIDTH, direction: "rtl" });
    const days = findAll(card, ".day").map((day) =>
      day.getBoundingClientRect(),
    );
    const axis = findOne(card, ".axis").getBoundingClientRect();
    expect(days[0]?.right).toBeLessThanOrEqual(axis.left);
    expect(days[1]?.right).toBeCloseTo(days[0]?.left ?? 0);
  });
});

describe("The bars", () => {
  it("are as high as their amounts on the axis", async () => {
    const card = await placeCard({ width: DESKTOP_WIDTH });
    const bar = findOne(card, ".plot.snow:has(.largest) .bar");
    const zero = bar.getBoundingClientRect().bottom;
    const pixelsPerInch = heightOf(bar) / 5.5;

    expect(findOne(card, ".plot.snow .largest").textContent).toBe("5.5");
    const [, snowAxis] = findAll(card, ".axis-labels");
    for (const label of snowAxis?.children ?? []) {
      const inches = Number(label.textContent);
      const distance = zero - label.getBoundingClientRect().top;
      expect(Math.abs(distance - inches * pixelsPerInch)).toBeLessThan(1.5);
    }
  });
});

describe("The temperatures", () => {
  it("are at the height of their titles", async () => {
    const card = await placeCard({ width: DESKTOP_WIDTH });
    const topsOf = (selector: string) =>
      findAll(card, selector).map(
        (element) => element.getBoundingClientRect().top,
      );
    const [high, low] = topsOf(".axis .temperature");

    expect(low).toBeGreaterThan(high ?? 0);
    for (const [index, top] of topsOf(".days .temperature").entries()) {
      expect(top).toBeCloseTo((index % 2 === 0 ? high : low) ?? 0);
    }
  });

  it.each([215, 260, 320, PHONE_WIDTH])(
    "stay away from their titles in the first column at %i pixels",
    async (width) => {
      // The first of these days shows its date in the narrowest columns too.
      const options = { days_back: 27, days_ahead: 14 };
      const readings = WET_READINGS;
      const card = await placeCard({ width, options, readings });

      const problems = findLayoutProblems(card);
      expect(problems.filter((text) => /"[HL]"/.test(text))).toEqual([]);
    },
  );

  it.each(["in", "mm"] as const)(
    "take no width from the bars with %s",
    async (unit) => {
      const setup = { width: DESKTOP_WIDTH, unit };
      const options = { show_temperatures: false };
      const shown = await placeCard(setup);
      const hidden = await placeCard({ ...setup, options });
      const widthOfDays = (card: PrecipitationCard) =>
        findOne(card, ".days").getBoundingClientRect().width;

      expect(widthOfDays(shown)).toBe(widthOfDays(hidden));
    },
  );

  it("have the minus sign before the digits on a right-to-left page", async () => {
    const readings = WET_READINGS;
    const direction = "rtl";
    const card = await placeCard({ width: DESKTOP_WIDTH, readings, direction });
    const low = ".days .temperature:last-child";

    expect(findOne(card, low).textContent).toBe("-13");
    expect(leftOf(card, low, "-")).toBeLessThan(leftOf(card, low, "13"));
  });

  it("leave no empty rows when the options turn them off", async () => {
    const options = { show_temperatures: false };
    const shown = await placeCard({ width: DESKTOP_WIDTH });
    const hidden = await placeCard({ width: DESKTOP_WIDTH, options });
    const heightOfChart = (card: PrecipitationCard) =>
      heightOf(findOne(card, ".chart"));

    // Two lines of 14 pixels.
    expect(heightOfChart(shown) - heightOfChart(hidden)).toBeCloseTo(28);
  });
});

describe("A narrow card", () => {
  const LARGEST = ["5.5", "0.50"];
  const LARGEST_AS_OTHER = ["0.47", "5.0"];

  it("shows the number of only the largest bars on a phone", async () => {
    const card = await placeCard({ width: PHONE_WIDTH });
    expect(visibleTexts(card, ".value")).toEqual(LARGEST);
    expect(visibleTexts(card, ".equivalent span")).toEqual(LARGEST_AS_OTHER);
    expect(visibleTexts(card, ".day-of-month")).toHaveLength(18);
  });

  it("shows the number of every bar on a desktop", async () => {
    const card = await placeCard({ width: DESKTOP_WIDTH });
    expect(visibleTexts(card, ".value")).toHaveLength(13);
    expect(visibleTexts(card, ".equivalent span")).toHaveLength(13);
  });

  it("shows long numbers only in wide columns", async () => {
    const setup = { readings: WET_READINGS };
    const narrow = await placeCard({ ...setup, width: DESKTOP_WIDTH });
    const wide = await placeCard({ ...setup, width: 550 });
    const longOnes = (card: PrecipitationCard) =>
      visibleTexts(card, ".plot.snow .value").filter((text) => text.length > 4);
    expect(longOnes(narrow)).toHaveLength(1);
    // The past days and today, because a forecast has no `~`.
    expect(longOnes(wide)).toHaveLength(11);
  });

  it("leaves out dates that have no room", async () => {
    const few = await placeCard({ width: 260 });
    const many = await placeCard({ width: 260, options: MOST_DAYS });
    const EVERY_THIRD = ["16", "19", "22", "25", "28", "31"];
    const EVERY_NINTH = ["28", "7", "16", "25", "3"];
    expect(visibleTexts(few, ".day-of-month")).toEqual(EVERY_THIRD);
    expect(visibleTexts(many, ".day-of-month")).toEqual(EVERY_NINTH);
  });

  it("shows every temperature with two digits on a phone", async () => {
    const card = await placeCard({ width: PHONE_WIDTH });
    expect(visibleTexts(card, ".days .temperature")).toHaveLength(2 * 18);
  });

  it("leaves out temperatures that have no room", async () => {
    const shownAt = async (setup: CardSetup) => {
      const card = await placeCard(setup);
      return visibleTexts(card, ".days .temperature");
    };
    const extreme = { readings: WET_READINGS };
    const EVERY_THIRD = Array.from({ length: 6 }, () => ["104", "-13"]).flat();
    const EVERY_NINTH = EVERY_THIRD.slice(0, 2 * 5);

    expect(await shownAt({ width: 260 })).toHaveLength(2 * 6);
    expect(await shownAt({ ...extreme, width: PHONE_WIDTH })).toEqual(
      EVERY_THIRD,
    );
    expect(await shownAt({ ...extreme, width: 440 })).toHaveLength(2 * 18);
    const many = { ...extreme, options: MOST_DAYS };
    expect(await shownAt({ ...many, width: 320 })).toEqual(EVERY_NINTH);
  });

  it("leaves out snow as rain when the title has no room for it", async () => {
    const card = await placeCard({ width: 215 });
    expect(visibleTexts(card, ".value")).toEqual(LARGEST);
    expect(visibleTexts(card, ".equivalent span")).toEqual([]);
    expect(visibleTexts(card, ".equivalent-title")).toEqual([]);
  });
});
