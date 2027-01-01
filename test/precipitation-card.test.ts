/**
 * Tests the card element the way a dashboard uses it: configure it, add it to
 * the page, and read what it shows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createStubConfig } from "../src/card-editor";
import { TEXT } from "../src/constants";
import type { CardConfig, HomeAssistant } from "../src/home-assistant";
import type { Readings } from "../src/precipitation";
import { PrecipitationCard } from "../src/precipitation-card";
import {
  SAMPLE_NOW,
  SAMPLE_READINGS,
  SAMPLE_TIME_ZONE,
  createWeather,
} from "./sample-readings";

// The browser creates only registered elements.
customElements.define("test-precipitation-card", PrecipitationCard);

const CONFIG: CardConfig = { type: "custom:ha-precipitation-card" };

/** The kind and the unit of a panel, without the rest of its title. */
const PANEL_NAME = ".panel-title span:first-child";

function createHass(
  unit: string,
  language = "en",
  numberFormat = "language",
): HomeAssistant {
  return {
    config: {
      latitude: 46.53,
      longitude: -87.55,
      location_name: "Home",
      time_zone: "America/Detroit",
      unit_system: { accumulated_precipitation: unit },
    },
    locale: {
      language,
      number_format: numberFormat,
      time_format: "language",
      time_zone: "local",
    },
  };
}

interface CardSetup {
  readonly options?: Readonly<Record<string, unknown>>;
  readonly hass?: HomeAssistant;
  readonly readings?: Readings;
}

async function showCard({
  options = {},
  hass = createHass("in"),
  readings = SAMPLE_READINGS,
}: CardSetup = {}): Promise<PrecipitationCard> {
  const card = new PrecipitationCard();
  card.setConfig({ ...CONFIG, ...options });
  card.hass = hass;
  card.weather = createWeather(readings);
  document.body.append(card);
  await card.updateComplete;
  return card;
}

function findAll(card: PrecipitationCard, selector: string): HTMLElement[] {
  return [...(card.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? [])];
}

function findChart(card: PrecipitationCard): HTMLElement {
  const [chart] = findAll(card, ".days");
  if (!chart) {
    throw new Error("The card has no chart.");
  }
  return chart;
}

/** Only some of these events bubble, as in a browser. */
function pointerEvent(type: string, pointerType: string): PointerEvent {
  const bubbles = type === "pointerup";
  return new PointerEvent(type, { pointerType, bubbles, composed: bubbles });
}

/** Reads the texts, with ordinary spaces and without the line breaks. */
function textsOf(card: PrecipitationCard, selector: string): string[] {
  return findAll(card, selector).map((element) =>
    element.textContent.replaceAll(/\s+/g, " ").trim(),
  );
}

function findDay(card: PrecipitationCard, dayOfMonth: string): HTMLElement {
  const day = findAll(card, ".day").find(
    (element) =>
      element.querySelector(".day-of-month")?.textContent === dayOfMonth,
  );
  if (!day) {
    throw new Error(`Found no day ${dayOfMonth}`);
  }
  return day;
}

/** Presses a key on the day with the focus. Tells whether the card used it. */
function pressKey(card: PrecipitationCard, init: KeyboardEventInit): boolean {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  card.shadowRoot?.activeElement?.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  vi.stubEnv("TZ", SAMPLE_TIME_ZONE);
  vi.useFakeTimers({ toFake: ["Date"], now: SAMPLE_NOW });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  document.body.replaceChildren();
});

describe("PrecipitationCard without weather", () => {
  it("tells inside a Home Assistant card that it loads the weather", async () => {
    const card = new PrecipitationCard();
    card.setConfig(CONFIG);
    card.hass = createHass("in");
    document.body.append(card);
    await card.updateComplete;

    expect(textsOf(card, "ha-card .card-content")).toEqual([TEXT.loading]);
    expect(findAll(card, ".day")).toHaveLength(0);
  });

  it.each([undefined, null, "text", 5, []])(
    "rejects the configuration %j",
    (config) => {
      const card = new PrecipitationCard();

      expect(() => {
        card.setConfig(config as unknown as CardConfig);
      }).toThrow(TEXT.invalidConfig);
    },
  );
});

describe("PrecipitationCard editor", () => {
  it("gives Home Assistant the form and the first options", () => {
    const fields = PrecipitationCard.getConfigForm().schema;

    expect(fields.length).toBeGreaterThan(0);
    expect(PrecipitationCard.getStubConfig()).toEqual(createStubConfig());
  });
});

describe("PrecipitationCard title", () => {
  /** Home Assistant's frame of a card draws the title from this. */
  const titleOf = (card: PrecipitationCard) =>
    findAll(card, "ha-card").at(0)?.getAttribute("header");

  it("names the card, also before it has the weather", async () => {
    const card = new PrecipitationCard();
    card.setConfig(CONFIG);
    document.body.append(card);
    await card.updateComplete;

    expect(titleOf(card)).toBe("Precipitation");
  });

  it("shows the text of the user, until the user hides it", async () => {
    const card = await showCard({ options: { title: "Snow at the airport" } });
    expect(titleOf(card)).toBe("Snow at the airport");

    const options = { show_title: false };
    card.setConfig({ ...CONFIG, ...options });
    await card.updateComplete;
    expect(titleOf(card)).toBeNull();
  });
});

describe("PrecipitationCard location", () => {
  const AIRPORT = { latitude: 47.46, longitude: 8.56 };

  it("names the town above the chart, with and without a title", async () => {
    for (const options of [{}, { show_title: false }]) {
      const card = await showCard({ options });

      expect(textsOf(card, ".card-content > .place:first-child")).toEqual([
        "Negaunee, MI",
      ]);
    }
  });

  it("follows the options and the name of the home", async () => {
    const card = await showCard();
    card.weather = { ...createWeather(SAMPLE_READINGS), town: null };
    await card.updateComplete;
    expect(textsOf(card, ".place")).toEqual(["Home"]);

    const hass = createHass("in");
    card.hass = { ...hass, config: { ...hass.config, location_name: "Cabin" } };
    await card.updateComplete;
    expect(textsOf(card, ".place")).toEqual(["Cabin"]);

    const options = { location: AIRPORT };
    card.setConfig({ ...CONFIG, ...options });
    await card.updateComplete;
    expect(textsOf(card, ".place")).toEqual(["47.46° N, 8.56° E"]);
  });

  it("does not show the location when the user turns it off", async () => {
    const card = await showCard({ options: { show_location: false } });

    expect(findAll(card, ".place")).toEqual([]);
    expect(findAll(card, ".days")).toHaveLength(1);
  });
});

describe("PrecipitationCard size", () => {
  it.each([
    ["everything", {}, 14],
    ["no title", { show_title: false }, 13],
    ["no location", { show_location: false }, 14],
    ["no snow", { show_snow: false }, 11],
    ["no rain", { show_rain: false }, 11],
    ["no temperatures", { show_temperatures: false }, 13],
    ["no summary", { show_watering: false }, 12],
    ["only rain", { show_snow: false, show_watering: false }, 9],
    ["only the summary", { show_snow: false, show_rain: false }, 5],
  ])("tells the dashboard the height for %s", (_name, options, rows) => {
    const card = new PrecipitationCard();
    card.setConfig({ ...CONFIG, ...options });

    expect(card.getCardSize()).toBe(rows);
  });

  it("has a size before the dashboard configures it", () => {
    const card = new PrecipitationCard();

    expect(card.getCardSize()).toBe(14);
    expect(card.getGridOptions()).toEqual({ columns: 12, min_columns: 6 });
  });
});

describe("PrecipitationCard chart", () => {
  it("shows the past days, today, and the forecast", async () => {
    const card = await showCard();

    const days = textsOf(card, ".day-of-month");
    expect(days).toHaveLength(18);
    expect(days.at(0)).toBe("15");
    expect(days.at(-1)).toBe("1");
    expect(textsOf(card, ".day.today .day-of-month")).toEqual(["25"]);
  });

  it.each([
    ["fa", "۴", "۴ دی"],
    ["bn", "২৫", "২৫"],
    // The format of a whole date adds a character to the day.
    ["ja", "25", "25日"],
  ])(
    "writes the day in the language %s as in its title",
    async (language, dayOfMonth, inTitle) => {
      const card = await showCard({ hass: createHass("mm", language) });

      expect(textsOf(card, ".day.today .day-of-month")).toEqual([dayOfMonth]);
      expect(textsOf(card, ".readout .title").at(0)).toContain(inTitle);
    },
  );

  it("shows only the days that the options ask for", async () => {
    const card = await showCard({ options: { days_back: 1, days_ahead: 0 } });

    expect(textsOf(card, ".day-of-month")).toEqual(["24", "25"]);
    // The summary still needs the whole week and the coming days.
    expect(textsOf(card, ".fact").at(0)).toContain("0.95 in");
    expect(textsOf(card, ".fact").at(1)).toContain("0.70 in");
  });

  it("uses the date at the location, not of UTC", async () => {
    // 21:00 at the airport, but already the next day in UTC.
    vi.setSystemTime(new Date("2026-12-26T02:00:00Z"));
    const card = await showCard();

    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
  });

  it("shows the weekday of each date, wherever the browser is", async () => {
    vi.stubEnv("TZ", "America/Los_Angeles");
    const card = await showCard();

    const weekdays = textsOf(card, ".day-label span:first-child");
    // The first day is Tuesday, December 15.
    expect(weekdays.slice(0, 7)).toEqual(["T", "W", "T", "F", "S", "S", "M"]);
  });

  it("gives each bar the height of its own amount", async () => {
    const card = await showCard();

    const heightOf = (part: string) => {
      const selector = `.day.today .plot.snow .bar.${part}`;
      return Number.parseFloat(
        findAll(card, selector).at(0)?.style.height ?? "",
      );
    };
    // 1.4 in and 2.5 in, on an axis of 6 in.
    expect(heightOf("observed")).toBeCloseTo(23.6, 1);
    expect(heightOf("expected")).toBeCloseTo(41.3, 1);
  });

  it("draws one line for each step of the axis", async () => {
    const card = await showCard();

    const stepsOf = (kind: string) =>
      findAll(card, `.day.today .plot.${kind}`)
        .at(0)
        ?.style.getPropertyValue("--steps");
    expect(textsOf(card, ".axis-labels span")).toEqual(
      ["0", "0.25", "0.5"].concat(["0", "2", "4", "6"]),
    );
    expect(stepsOf("snow")).toBe("3");
    expect(stepsOf("rain")).toBe("2");
  });

  it("marks what stays visible on a narrow card", async () => {
    const observedHours = SAMPLE_READINGS.observedHours.slice(0, -1);
    const card = await showCard({
      readings: { ...SAMPLE_READINGS, observedHours },
    });

    const dates = textsOf(card, ".day-label:not(.minor) .day-of-month");
    expect(dates).toEqual(["16", "19", "22", "25", "28", "31"]);
    expect(textsOf(card, ".value.largest")).toEqual(["5.5", "0.50"]);
    expect(textsOf(card, ".value.unknown")).toEqual(["?", "?"]);
  });

  it("marks a label that needs a wide column", async () => {
    const card = await showCard({
      hass: createHass("mm"),
      readings: { ...SAMPLE_READINGS, measuredSnowCm: new Map() },
    });

    const wide = textsOf(card, ".value.wide");
    const others = textsOf(card, ".value:not(.wide)");
    expect(wide.length).toBeGreaterThan(0);
    expect(wide.every((label) => label.length > 4)).toBe(true);
    expect(others.every((label) => label.length <= 4)).toBe(true);
  });

  it("marks the dates that stay on a very narrow column", async () => {
    const card = await showCard();

    const dates = textsOf(card, ".day-label.major .day-of-month");
    expect(dates).toEqual(["16", "25"]);
  });

  it("shows snow and rain in the units of Home Assistant", async () => {
    const imperial = await showCard();
    const metric = await showCard({ hass: createHass("mm") });
    const override = await showCard({ options: { units: "metric" } });

    expect(textsOf(imperial, PANEL_NAME)).toEqual(["Rain (in)", "Snow (in)"]);
    expect(textsOf(metric, PANEL_NAME)).toEqual(["Rain (mm)", "Snow (cm)"]);
    expect(textsOf(override, PANEL_NAME)).toEqual(["Rain (mm)", "Snow (cm)"]);
  });

  it.each([
    ["in", {}, "Weekly target 1.00 in"],
    ["mm", {}, "Weekly target 25.0 mm"],
    ["mm", { weekly_target: 2, weekly_target_unit: "in" }, "50.8 mm"],
  ])(
    "shows the target of a home that uses %s with %j",
    async (unit, options, expected) => {
      const card = await showCard({ hass: createHass(unit), options });

      expect(textsOf(card, ".fact").at(-1)).toContain(expected);
    },
  );

  it("counts cold water as rain only down to the coldest rain", async () => {
    // A station missed the snow of December 24. Of its 9 hours with 0.5 mm of
    // water, 6 are at -5°C or warmer, and all are between -8°C and 0°C.
    const measuredSnowCm = new Map([["2026-12-24", 0]]);
    const readings = { ...SAMPLE_READINGS, measuredSnowCm };
    const rainOf = async (options: Readonly<Record<string, unknown>>) => {
      const card = await showCard({ options, readings });
      findDay(card, "24").click();
      await card.updateComplete;
      return textsOf(card, ".readout .rain .amounts span:first-child").at(0);
    };

    expect(await rainOf({})).toBe("0.12 in");
    expect(await rainOf({ coldest_rain: -8, coldest_rain_unit: "C" })).toBe(
      "0.18 in",
    );
    expect(await rainOf({ coldest_rain: 32, coldest_rain_unit: "F" })).toBe(
      "0 in",
    );
  });

  it.each([
    [{}, ["Rain", "Snow"]],
    [{ top_chart: "rain" }, ["Rain", "Snow"]],
    [{ top_chart: "snow" }, ["Snow", "Rain"]],
  ])("orders the charts and the texts by %j", async (options, order) => {
    const card = await showCard({ options });
    const orderIn = (text: string | null | undefined) =>
      (text?.match(/\b(Rain|Snow)\b/g) ?? []).join();
    const plots = [...findDay(card, "18").querySelectorAll(".plot")];

    expect(orderIn(textsOf(card, PANEL_NAME).join())).toBe(order.join());
    expect(plots.map(({ classList }) => classList.contains("rain"))).toEqual(
      order.map((kind) => kind === "Rain"),
    );
    expect(orderIn(textsOf(card, ".readout").at(0))).toBe(order.join());
    expect(orderIn(findDay(card, "18").getAttribute("aria-label"))).toBe(
      order.join(),
    );
  });

  it.each(["rain", "snow"])(
    "shows one chart, whichever is on top, such as %s",
    async (top) => {
      const options = { top_chart: top, show_rain: false };
      const card = await showCard({ options });

      expect(textsOf(card, PANEL_NAME)).toEqual(["Snow (in)"]);
    },
  );

  it("can leave out the snow", async () => {
    const card = await showCard({ options: { show_snow: false } });

    expect(textsOf(card, PANEL_NAME)).toEqual(["Rain (in)"]);
    expect(findAll(card, ".readout .snow")).toHaveLength(0);
    expect(findAll(card, ".watering")).toHaveLength(1);
    expect(textsOf(card, ".key")).toEqual(["Fell", "Forecast"]);
    const chart = findAll(card, ".chart").at(0);
    expect(chart?.getAttribute("aria-label")).not.toContain("Snow");
    expect(findDay(card, "18").getAttribute("aria-label")).not.toContain(
      "Snow",
    );
  });

  it("shows below each bar what it would be as the other kind", async () => {
    const card = await showCard();

    const belowBars = (dayOfMonth: string) =>
      [...findDay(card, dayOfMonth).querySelectorAll(".equivalent")].map(
        (element) => element.textContent.trim(),
      );
    expect(textsOf(card, ".equivalent-title")).toEqual([
      "below: as snow (in)",
      "below: as rain (in)",
    ]);
    // 12 mm of water in 14 cm of snow, and 8 mm of rain.
    expect(belowBars("18")).toEqual(["", "0.47"]);
    expect(belowBars("22")).toEqual(["3.1", ""]);
    expect(textsOf(card, ".equivalent .largest")).toEqual(["0.47", "5.0"]);
  });

  it("marks a number below a bar that needs a wide column", async () => {
    const observedHours = SAMPLE_READINGS.observedHours.map((hour) => ({
      ...hour,
      waterMm: 0.002,
      temperatureC: -5,
      kind: "snow" as const,
    }));
    const card = await showCard({
      readings: {
        ...SAMPLE_READINGS,
        observedHours,
        measuredSnowCm: new Map(),
      },
    });

    const wide = textsOf(card, ".equivalent .wide");
    expect(wide.length).toBeGreaterThan(0);
    expect(wide.every((label) => label === "<0.01")).toBe(true);
  });

  it.each(["show_snow", "show_rain", "show_equivalents"])(
    "does not show the other kind when %s is off",
    async (option) => {
      const card = await showCard({ options: { [option]: false } });

      expect(findAll(card, ".equivalent-title")).toHaveLength(0);
      expect(findAll(card, ".equivalent")).toHaveLength(0);
      const label = findDay(card, "18").getAttribute("aria-label");
      expect(label).not.toMatch(/As (rain|snow)/);
      expect(findAll(card, ".as-other")).toHaveLength(0);
    },
  );

  it("can leave out the watering summary and keep the rain", async () => {
    const card = await showCard({ options: { show_watering: false } });

    expect(textsOf(card, PANEL_NAME)).toEqual(["Rain (in)", "Snow (in)"]);
    expect(findAll(card, ".readout .rain")).toHaveLength(1);
    expect(findAll(card, ".watering")).toHaveLength(0);
  });

  it("can leave out the rain and keep the watering summary", async () => {
    const card = await showCard({ options: { show_rain: false } });

    expect(textsOf(card, PANEL_NAME)).toEqual(["Snow (in)"]);
    expect(findAll(card, ".readout .rain")).toHaveLength(0);
    // The summary counts the rain, although the chart does not show it.
    expect(textsOf(card, ".fact").at(0)).toBe("Last 7 days 0.95 in");
    expect(textsOf(card, ".key")).toContain(TEXT.keyEstimated);
  });

  it("can show only the watering summary", async () => {
    const complete = await showCard();
    const card = await showCard({
      options: { show_snow: false, show_rain: false },
    });

    expect(findAll(card, ".chart, .keys, .readouts")).toHaveLength(0);
    expect(textsOf(card, ".watering")).toEqual(textsOf(complete, ".watering"));
    expect(textsOf(card, ".credits")).toEqual(textsOf(complete, ".credits"));
  });

  it("explains the mark of an estimate only when it uses it", async () => {
    const estimated = await showCard();
    const observedHours = SAMPLE_READINGS.observedHours.map((hour) => ({
      ...hour,
      waterMm: 0,
    }));
    const dry = await showCard({
      readings: { ...SAMPLE_READINGS, observedHours },
    });

    expect(textsOf(estimated, ".key")).toEqual([
      "Fell",
      "Forecast",
      "~ Estimated",
    ]);
    expect(textsOf(dry, ".key")).toEqual(["Fell", "Forecast"]);
  });
});

describe("PrecipitationCard temperatures", () => {
  const temperaturesOf = (card: PrecipitationCard, dayOfMonth: string) =>
    [...findDay(card, dayOfMonth).querySelectorAll(".temperature")].map(
      (element) => element.textContent,
    );
  const TITLES = ".axis .temperature";

  it("shows the high and the low of each day below its date", async () => {
    const card = await showCard();

    expect(textsOf(card, TITLES)).toEqual(["H", "L"]);
    expect(findAll(card, ".days .temperature")).toHaveLength(2 * 18);
    const label = [...findDay(card, "18").querySelectorAll(".day-label span")];
    const texts = label.map(({ textContent }) => textContent);
    expect(texts).toEqual(["F", "18", "32", "25"]);
    // Today has hours that are over, and hours of the forecast.
    expect(temperaturesOf(card, "25")).toEqual(["30", "23"]);
    expect(temperaturesOf(card, "28")).toEqual(["41", "34"]);
  });

  it("tells those of the chosen day below the chart", async () => {
    const card = await showCard();
    expect(textsOf(card, ".readout .high-and-low")).toEqual([
      "Temp high 30°F, low 23°F",
    ]);

    findDay(card, "28").click();
    await card.updateComplete;

    expect(textsOf(card, ".readout .high-and-low")).toEqual([
      "Temp high 41°F, low 34°F",
    ]);
  });

  it("shows them in the units of the card", async () => {
    const metric = await showCard({ hass: createHass("mm") });
    const override = await showCard({ options: { units: "metric" } });

    for (const card of [metric, override]) {
      expect(temperaturesOf(card, "18")).toEqual(["0", "-4"]);
      expect(findDay(card, "18").getAttribute("aria-label")).toContain(
        "Temperature: high 0°C, low -4°C.",
      );
    }
  });

  it("can leave them out", async () => {
    const card = await showCard({ options: { show_temperatures: false } });

    expect(
      findAll(card, ".temperature, .temperature-titles, .high-and-low"),
    ).toEqual([]);
    expect(findDay(card, "18").getAttribute("aria-label")).not.toContain(
      "Temperature",
    );
    expect(textsOf(card, ".day-of-month")).toHaveLength(18);
  });

  it("marks those that need a wide column", async () => {
    const observedHours = SAMPLE_READINGS.observedHours.map((hour) => ({
      ...hour,
      temperatureC: hour.start.getUTCHours() < 12 ? -25 : 40,
    }));
    const card = await showCard({
      readings: { ...SAMPLE_READINGS, observedHours },
    });

    expect(temperaturesOf(card, "18")).toEqual(["104", "-13"]);
    // The 10 days before today. The forecast has only two digits.
    expect(textsOf(card, ".temperature.wide")).toHaveLength(2 * 10 + 2);
    expect(findAll(card, ".axis .temperature.wide")).toEqual([]);
  });

  it.each([
    ["he", "\u200e-5"],
    ["ar-EG", "\u061c-\u0665"],
  ])(
    "does not count the invisible mark before a minus sign in %s",
    async (language, label) => {
      const readings = {
        ...SAMPLE_READINGS,
        observedHours: SAMPLE_READINGS.observedHours.map((hour) => ({
          ...hour,
          temperatureC: -5,
        })),
      };
      const card = await showCard({
        hass: createHass("mm", language),
        readings,
      });

      expect(textsOf(card, ".days .temperature")).toContain(label);
      expect(findAll(card, ".temperature.wide")).toEqual([]);
    },
  );

  it("shows an unknown one with the sign of the bars", async () => {
    const observedHours = SAMPLE_READINGS.observedHours.slice(1);
    const card = await showCard({
      readings: { ...SAMPLE_READINGS, observedHours },
    });

    expect(temperaturesOf(card, "15")).toEqual(["?", "?"]);
    expect(findDay(card, "15").getAttribute("aria-label")).toContain(
      "Temperature: unknown.",
    );
    expect(temperaturesOf(card, "16")).toEqual(["45", "37"]);
  });
});

describe("PrecipitationCard details", () => {
  it("describes today until the user chooses a day", async () => {
    const card = await showCard();

    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
    expect(textsOf(card, ".readout .snow")).toEqual([
      "Snow 1.4 in (estimated) until 2 PM, 2.5 in forecast As rain: 0.28 in",
    ]);
  });

  it("describes the day under the mouse, and then today again", async () => {
    const card = await showCard();

    findDay(card, "18").dispatchEvent(pointerEvent("pointerenter", "mouse"));
    await card.updateComplete;
    expect(textsOf(card, ".readout")).toEqual([
      "Fri, Dec 18 Rain 0 in Snow 5.5 in (measured) As rain: 0.47 in " +
        "Temp high 32°F, low 25°F",
    ]);
    expect(textsOf(card, ".day.selected .day-of-month")).toEqual(["18"]);

    findChart(card).dispatchEvent(pointerEvent("pointerleave", "mouse"));
    await card.updateComplete;
    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
  });

  it("keeps room for the text of every day", async () => {
    const card = await showCard();
    const today = textsOf(card, ".readout");

    findDay(card, "18").click();
    await card.updateComplete;

    expect(textsOf(card, ".readout")).not.toEqual(today);
    const rooms = findAll(card, ".room");
    expect(rooms).toHaveLength(18);
    expect(textsOf(card, ".room")).toContain(today[0]);
    expect(textsOf(card, ".room")).toContain(textsOf(card, ".readout")[0]);
    const hidden = rooms.map((room) => room.getAttribute("aria-hidden"));
    expect(hidden).toEqual(rooms.map(() => "true"));
  });

  it("describes the day that the user taps", async () => {
    const card = await showCard();

    findDay(card, "28").click();
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Mon, Dec 28"]);
  });

  it("does not choose a day when a finger only touches it to scroll", async () => {
    const card = await showCard();

    findDay(card, "18").dispatchEvent(pointerEvent("pointerenter", "touch"));
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
  });

  it.each([
    { gesture: "scrolls", types: ["pointerenter", "pointerleave"] },
    { gesture: "presses long", types: ["pointerup", "pointerleave"] },
  ])(
    "keeps the chosen day when a finger $gesture on the chart",
    async ({ types }) => {
      const card = await showCard();
      findDay(card, "28").click();

      for (const type of types) {
        const target =
          type === "pointerleave" ? findChart(card) : findDay(card, "18");
        target.dispatchEvent(pointerEvent(type, "touch"));
      }
      await card.updateComplete;

      expect(textsOf(card, ".readout .title")).toEqual(["Mon, Dec 28"]);
    },
  );

  it("keeps the day that the user taps while a mouse rests elsewhere", async () => {
    const card = await showCard();
    const day = findDay(card, "28");
    day.click();

    // The browser sends these after the tap, for the mouse.
    day.dispatchEvent(new MouseEvent("mouseleave"));
    findChart(card).dispatchEvent(new MouseEvent("mouseleave"));
    findDay(card, "18").dispatchEvent(new MouseEvent("mouseenter"));
    await card.updateComplete;
    expect(textsOf(card, ".readout .title")).toEqual(["Mon, Dec 28"]);
  });

  it.each([
    { pointerType: "touch", title: "Today, Fri, Dec 25" },
    { pointerType: "pen", title: "Today, Fri, Dec 25" },
    { pointerType: "mouse", title: "Mon, Dec 28" },
  ])(
    "describes $title after a $pointerType elsewhere",
    async ({ pointerType, title }) => {
      const card = await showCard();
      findDay(card, "28").click();

      document.body.dispatchEvent(pointerEvent("pointerup", pointerType));
      await card.updateComplete;

      expect(textsOf(card, ".readout .title")).toEqual([title]);
    },
  );

  it("ignores taps while it is not on the page", async () => {
    const card = await showCard();
    findDay(card, "28").click();

    card.remove();
    document.body.dispatchEvent(pointerEvent("pointerup", "touch"));
    document.body.append(card);
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Mon, Dec 28"]);
  });

  it("moves between the days with the arrow keys", async () => {
    const card = await showCard();
    const press = async (key: string) => {
      card.shadowRoot?.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
      await card.updateComplete;
      return textsOf(card, ".readout .title").at(0);
    };

    // Only one day is in the tab order.
    const [start, ...others] = findAll(card, '.day[tabindex="0"]');
    expect(others).toHaveLength(0);
    start?.focus();

    expect(await press("ArrowLeft")).toBe("Thu, Dec 24");
    expect(await press("ArrowRight")).toBe("Today, Fri, Dec 25");
    expect(await press("Home")).toBe("Tue, Dec 15");
    expect(await press("ArrowLeft")).toBe("Tue, Dec 15");
    expect(await press("End")).toBe("Fri, Jan 1");
    expect(await press("ArrowRight")).toBe("Fri, Jan 1");
    expect(await press("a")).toBe("Fri, Jan 1");
  });

  it("keeps the page still only for the keys that it uses", async () => {
    const card = await showCard();
    findDay(card, "25").focus();

    expect(pressKey(card, { key: "ArrowLeft" })).toBe(true);
    expect(pressKey(card, { key: "ArrowDown" })).toBe(false);
  });

  it.each(["altKey", "ctrlKey", "metaKey", "shiftKey"])(
    "leaves the shortcuts of the browser with %s alone",
    async (modifier) => {
      const card = await showCard();
      findDay(card, "25").focus();

      expect(pressKey(card, { key: "ArrowLeft", [modifier]: true })).toBe(
        false,
      );
      expect(pressKey(card, { key: "Home", [modifier]: true })).toBe(false);
      await card.updateComplete;
      expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
    },
  );

  it("moves the way the arrow points in a right-to-left language", async () => {
    const card = await showCard();
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      direction: "rtl",
    } as CSSStyleDeclaration);
    const press = async (key: string) => {
      pressKey(card, { key });
      await card.updateComplete;
      return textsOf(card, ".readout .title").at(0);
    };
    findDay(card, "25").focus();

    // The days run from right to left, so the next day is on the left.
    expect(await press("ArrowLeft")).toBe("Sat, Dec 26");
    expect(await press("ArrowRight")).toBe("Today, Fri, Dec 25");
    expect(await press("Home")).toBe("Tue, Dec 15");
  });

  it("gives every amount to screen readers", async () => {
    const card = await showCard();

    expect(textsOf(card, '[aria-current="date"] .day-of-month')).toEqual([
      "25",
    ]);
    const label = findDay(card, "18").getAttribute("aria-label");
    expect(label?.replaceAll("\u00a0", " ")).toBe(
      "Fri, Dec 18. Rain: 0 in. Snow: 5.5 in (measured). As rain: 0.47 in. " +
        "Temperature: high 32°F, low 25°F.",
    );
  });
});

describe("PrecipitationCard updates", () => {
  it("draws again only when Home Assistant's settings change", async () => {
    const card = await showCard();
    const render = vi.spyOn(card, "render");

    // Home Assistant sets a new object for each state change in the home.
    card.hass = createHass("in");
    await card.updateComplete;
    expect(render).not.toHaveBeenCalled();

    card.hass = createHass("mm");
    await card.updateComplete;
    expect(textsOf(card, PANEL_NAME).at(0)).toBe("Rain (mm)");

    card.hass = createHass("mm", "de");
    await card.updateComplete;
    expect(textsOf(card, ".readout .title").at(0)).toContain("Fr");
    expect(textsOf(card, ".fact").at(-1)).toContain("25,0 mm");

    card.hass = createHass("mm", "de", "comma_decimal");
    await card.updateComplete;
    expect(textsOf(card, ".fact").at(-1)).toContain("25.0 mm");
    expect(render).toHaveBeenCalledTimes(3);
  });

  it("moves to the new day after midnight, when the home changes", async () => {
    const card = await showCard();

    // 0:00 at the airport.
    vi.setSystemTime(new Date("2026-12-26T05:00:00Z"));
    card.hass = createHass("in");
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Today, Sat, Dec 26"]);
    expect(textsOf(card, ".day.today .day-of-month")).toEqual(["26"]);
  });

  it("moves to the new day after midnight, when the user chooses a day", async () => {
    const card = await showCard();

    vi.setSystemTime(new Date("2026-12-26T05:00:00Z"));
    findDay(card, "24").click();
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Thu, Dec 24"]);
    expect(textsOf(card, ".day.today .day-of-month")).toEqual(["26"]);
  });

  it("describes today when the user chooses a day that midnight removes", async () => {
    const card = await showCard();
    const oldest = card.shadowRoot?.querySelector<HTMLElement>(".day");

    vi.setSystemTime(new Date("2026-12-26T05:00:00Z"));
    oldest?.click();
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Today, Sat, Dec 26"]);
  });

  it("stops counting an old forecast when time passes without weather", async () => {
    const card = await showCard();
    const readRain = () => textsOf(card, ".readout .rain").at(0);
    expect(readRain()).toBe("Rain 0 in until 2 PM, 0 in forecast");

    // The observations end at 14:00, and it is now 16:59 and then 17:00.
    vi.setSystemTime(new Date("2026-12-25T21:59:59Z"));
    card.hass = createHass("in");
    await card.updateComplete;
    expect(readRain()).toBe("Rain 0 in until 2 PM, 0 in forecast");

    vi.setSystemTime(new Date("2026-12-25T22:00:00Z"));
    card.hass = createHass("in");
    await card.updateComplete;
    expect(readRain()).toBe(
      "Rain 0 in until 2 PM, unknown until 3 PM, 0 in forecast",
    );
    expect(textsOf(card, ".day.today .value")).toEqual(["?", "?"]);
    expect(textsOf(card, ".fact").at(0)).toBe("Last 7 days at least 0.95 in");
  });

  it("counts it for longer when the options ask for rare updates", async () => {
    const card = await showCard({ options: { refresh_hours: 6 } });
    const render = vi.spyOn(card, "render");
    const readRain = () => textsOf(card, ".readout .rain").at(0);

    // It is now 21:59, and nothing that the card shows has changed.
    vi.setSystemTime(new Date("2026-12-26T02:59:59Z"));
    card.hass = createHass("in");
    await card.updateComplete;
    expect(render).not.toHaveBeenCalled();
    expect(readRain()).toBe("Rain 0 in until 2 PM, 0 in forecast");

    vi.setSystemTime(new Date("2026-12-26T03:00:00Z"));
    card.hass = createHass("in");
    await card.updateComplete;
    expect(readRain()).toBe(
      "Rain 0 in until 2 PM, unknown until 3 PM, 0 in forecast",
    );
  });

  it("names the hours of an earlier day without a report", async () => {
    const card = await showCard({ options: { refresh_hours: 24 } });
    const showFactsAt = async (time: string) => {
      vi.setSystemTime(new Date(time));
      card.hass = createHass("in");
      await card.updateComplete;
      return textsOf(card, ".fact");
    };
    // The observations end at 14:00 on December 25. It is now 23:59 there.
    expect(await showFactsAt("2026-12-26T04:59:59Z")).toEqual([
      "Last 7 days 0.95 in",
      "Next 3 days 0.70 in",
      "Weekly target 1.00 in",
    ]);

    const nextMorning = await showFactsAt("2026-12-26T14:30:00Z");
    expect(nextMorning.at(1)).toBe("Since 2 PM yesterday 0.19 in forecast");
    expect(nextMorning.at(2)).toBe("Next 3 days 1.01 in");

    // The forecast for the first of these hours no longer counts.
    const nextAfternoon = await showFactsAt("2026-12-26T21:30:00Z");
    expect(nextAfternoon.at(0)).toBe("Last 7 days at least 0.81 in");
    expect(nextAfternoon.at(1)).toBe("Since 3 PM yesterday 0.19 in forecast");

    // Without new weather, some of these hours can be older than yesterday.
    const secondMidnight = await showFactsAt("2026-12-27T05:00:00Z");
    expect(secondMidnight.at(1)).toBe(
      "Since 11 PM, Fri, Dec 25 0.30 in forecast",
    );
  });

  it("forgets the chosen day when the options no longer show it", async () => {
    const card = await showCard();
    findDay(card, "15").click();
    await card.updateComplete;

    card.setConfig({ ...CONFIG, days_back: 2 } as CardConfig);
    await card.updateComplete;
    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);

    card.setConfig(CONFIG);
    await card.updateComplete;
    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
  });

  it("keeps the chosen day when the options still show it", async () => {
    const card = await showCard();
    findDay(card, "24").click();
    await card.updateComplete;

    card.setConfig({ ...CONFIG, days_back: 2 } as CardConfig);
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Thu, Dec 24"]);
  });

  it("forgets the chosen day when the options hide the chart", async () => {
    const card = await showCard();
    findDay(card, "24").click();
    await card.updateComplete;

    card.setConfig({
      ...CONFIG,
      show_snow: false,
      show_rain: false,
    } as CardConfig);
    await card.updateComplete;
    card.setConfig(CONFIG);
    await card.updateComplete;

    expect(textsOf(card, ".readout .title")).toEqual(["Today, Fri, Dec 25"]);
  });
});
