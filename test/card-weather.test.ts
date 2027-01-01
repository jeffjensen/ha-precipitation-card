/**
 * Tests how the card follows the weather of its place, and what it says about
 * the services.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SERVICES, TEXT } from "../src/constants";
import type { HomeAssistant, ProfileLocale } from "../src/home-assistant";
import { PrecipitationCard } from "../src/precipitation-card";
import { RequestError } from "../src/sources/json-request";
import { WeatherFeeds } from "../src/weather-feed";
import {
  type Weather,
  WeatherLoader,
  type WeatherSources,
} from "../src/weather-loader";
import { WeatherStorage } from "../src/weather-storage";
import { SAMPLE_NOW, SAMPLE_READINGS, createWeather } from "./sample-readings";

customElements.define("test-weather-card", PrecipitationCard);

const MARQUETTE = { latitude: 46.53, longitude: -87.55 };
const DENVER = { latitude: 39.85, longitude: -104.66 };

function createHass(
  home = MARQUETTE,
  profile: Partial<ProfileLocale> = {},
): HomeAssistant {
  return {
    config: {
      ...home,
      location_name: "Home",
      time_zone: "America/Denver",
      unit_system: { accumulated_precipitation: "in" },
    },
    locale: {
      language: "en",
      number_format: "language",
      time_format: "language",
      time_zone: "local",
      ...profile,
    },
  };
}

/** The dashboard gives the options of the card together with its type. */
function configure(
  card: PrecipitationCard,
  options: Readonly<Record<string, unknown>>,
): void {
  card.setConfig({ type: "custom:ha-precipitation-card", ...options });
}

const loadModel = vi.fn<WeatherSources["loadModel"]>();

/** Creates new feeds, as each page does. The storage keeps the weather. */
function createFeeds(): WeatherFeeds {
  const none = () => Promise.reject(new Error("Not covered"));
  const loader = new WeatherLoader({
    loadModel,
    loadForecast: none,
    loadPastWater: none,
    loadSnowReports: none,
  });
  return new WeatherFeeds(loader, new WeatherStorage(() => localStorage));
}

/** Lets the answers arrive, and the card draw them. */
async function settle(card: PrecipitationCard): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
}

async function showCard(
  options: Readonly<Record<string, unknown>> = {},
): Promise<PrecipitationCard> {
  const card = new PrecipitationCard();
  configure(card, options);
  card.hass = createHass();
  document.body.append(card);
  await settle(card);
  return card;
}

function textOf(card: PrecipitationCard, selector: string): string | null {
  const text = card.shadowRoot?.querySelector(selector)?.textContent;
  return text?.replaceAll(/\s+/g, " ").trim() ?? null;
}

beforeEach(() => {
  vi.useFakeTimers({ now: SAMPLE_NOW });
  // The card writes the time of the last update in the time zone of the browser.
  vi.stubEnv("TZ", "America/Detroit");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  loadModel.mockReset();
  loadModel.mockResolvedValue({
    timeZone: "Europe/London",
    hours: SAMPLE_READINGS.forecastHours,
  });
  PrecipitationCard.feeds = createFeeds();
});

afterEach(() => {
  document.body.replaceChildren();
  PrecipitationCard.feeds = null;
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("The weather of the card", () => {
  it("is that of the home, until the options name another place", async () => {
    const card = await showCard();
    expect(loadModel).toHaveBeenLastCalledWith(MARQUETTE);
    expect(card.shadowRoot?.querySelectorAll(".day")).toHaveLength(18);

    configure(card, { location: DENVER });
    await settle(card);
    expect(loadModel).toHaveBeenLastCalledWith(DENVER);
  });

  it("follows the home when it moves", async () => {
    const card = await showCard();

    card.hass = createHass(DENVER);
    await settle(card);

    expect(loadModel).toHaveBeenLastCalledWith(DENVER);
  });

  it("comes from the services that the options name", async () => {
    loadModel.mockResolvedValue({
      timeZone: "America/Detroit",
      hours: SAMPLE_READINGS.forecastHours,
    });
    const card = await showCard();
    expect(textOf(card, ".notice")).toContain("National Weather Service");

    configure(card, {
      forecast_source: "open_meteo",
      past_source: "open_meteo",
      snow_source: "estimate",
    });
    await settle(card);

    expect(loadModel).toHaveBeenCalledTimes(2);
    expect(card.shadowRoot?.querySelector(".notice")).toBeNull();
  });

  it("does not load again when the options change something else", async () => {
    const card = await showCard();

    configure(card, { days_back: 3 });
    card.hass = createHass();
    await settle(card);

    expect(loadModel).toHaveBeenCalledTimes(1);
    expect(card.shadowRoot?.querySelectorAll(".day")).toHaveLength(11);
  });

  it("stays up to date only while the card is on the page", async () => {
    const card = await showCard();

    card.remove();
    await vi.advanceTimersByTimeAsync(3 * 3_600_000);
    expect(loadModel).toHaveBeenCalledTimes(1);

    document.body.append(card);
    await settle(card);
    expect(loadModel).toHaveBeenCalledTimes(2);
  });

  it("tells that it is loading, and then why it failed", async () => {
    let fail: (error: Error) => void = () => undefined;
    loadModel.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const card = await showCard();
    expect(textOf(card, ".card-content")).toBe(TEXT.loading);

    fail(new RequestError("No answer", null));
    await settle(card);
    // One of several cards can fail, so this one tells which place it is for.
    expect(textOf(card, ".place")).toBe("Home");
    expect(textOf(card, ".card-content")).toBe(
      "Home Could not load the weather: Open-Meteo did not answer. The internet " +
        "connection or the service can be down. The card tries again every " +
        "10 minutes. Refresh now",
    );
    expect(card.shadowRoot?.querySelector(".credits")).toBeNull();
  });

  it("tells how often it tries again", async () => {
    loadModel.mockRejectedValue(new RequestError("No answer", null));
    const card = await showCard({ retry_minutes: 30 });

    expect(textOf(card, ".card-content")).toContain(
      "The card tries again every 30 minutes.",
    );
  });

  it("tells that it tries again when the connection is back", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    loadModel.mockRejectedValue(new RequestError("No answer", null));
    const card = await showCard({ retry_minutes: 30 });

    expect(textOf(card, ".card-content")).toBe(
      "Home Could not load the weather: this device has no network " +
        "connection. The card tries again when the connection is back. " +
        "Refresh now",
    );
  });

  it("comes again after a failure as soon as the changed options say", async () => {
    loadModel.mockRejectedValue(new RequestError("No answer", null));
    const card = await showCard({ retry_minutes: 60 });
    configure(card, { retry_minutes: 5 });
    await settle(card);
    expect(loadModel).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(loadModel).toHaveBeenCalledTimes(2);
  });

  it("arrives as often as the options say, also after a change", async () => {
    const card = await showCard({ refresh_hours: 6 });
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(loadModel).toHaveBeenCalledTimes(1);

    // The weather is older than an hour now, so the card asks at once.
    configure(card, { refresh_hours: 1 });
    await settle(card);
    expect(loadModel).toHaveBeenCalledTimes(2);

    configure(card, { refresh_hours: 3 });
    await settle(card);
    await vi.advanceTimersByTimeAsync(2 * 3_600_000);
    expect(loadModel).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(loadModel).toHaveBeenCalledTimes(3);
  });

  it("stays known until a rare update is due", async () => {
    loadModel.mockResolvedValue({
      timeZone: "America/Detroit",
      hours: SAMPLE_READINGS.forecastHours,
    });
    const options = {
      past_source: "open_meteo",
      forecast_source: "open_meteo",
    };
    const card = await showCard({
      ...options,
      snow_source: "estimate",
      refresh_hours: 6,
    });

    // The observations end at 13:00, so the next answer comes after 19:15.
    await vi.advanceTimersByTimeAsync(5 * 3_600_000 + 14 * 60_000);
    card.hass = createHass();
    await settle(card);

    expect(loadModel).toHaveBeenCalledTimes(1);
    expect(textOf(card, ".readout .rain")).not.toContain("unknown");
    expect(card.shadowRoot?.querySelector(".value.unknown")).toBeNull();
  });

  it("tells why it has no newer weather", async () => {
    const card = await showCard();
    expect(card.shadowRoot?.querySelector(".notice")).toBeNull();
    loadModel.mockRejectedValue(new RequestError("An error", 503));

    await vi.advanceTimersByTimeAsync(3_600_000);
    await card.updateComplete;

    expect(textOf(card, ".notice")).toBe(
      "Could not load new weather: Open-Meteo answered with the error 503.",
    );
    expect(card.shadowRoot?.querySelectorAll(".day")).toHaveLength(18);
  });

  it("tells when the card loaded it", async () => {
    const card = await showCard();
    expect(textOf(card, ".as-of")).toBe("As of Dec 25, 2026, 2:00 PM");

    // The next answer comes 15 minutes later, and then none.
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    await card.updateComplete;
    expect(textOf(card, ".as-of")).toMatch(/2:1\d PM$/);
    const time = textOf(card, ".as-of");
    loadModel.mockRejectedValue(new RequestError("An error", 503));
    await vi.advanceTimersByTimeAsync(3 * 3_600_000);
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector(".notice")).not.toBeNull();
    expect(textOf(card, ".as-of")).toBe(time);
  });

  it("writes that time as the profile of the user says", async () => {
    const card = await showCard();

    // 14:00 here is 12:00 at the server in Denver.
    card.hass = createHass(MARQUETTE, { time_format: "24" });
    await card.updateComplete;
    expect(textOf(card, ".as-of")).toContain("Dec 25, 2026, 14:00");
    card.hass = createHass(MARQUETTE, {
      time_format: "24",
      time_zone: "server",
    });
    await card.updateComplete;
    expect(textOf(card, ".as-of")).toContain("Dec 25, 2026, 12:00");
    const { config, locale } = card.hass;
    card.hass = { config: { ...config, time_zone: "Europe/London" }, locale };
    await card.updateComplete;
    expect(textOf(card, ".as-of")).toContain("Dec 25, 2026, 19:00");
  });

  it("does not come from the earlier place after a move", async () => {
    const card = await showCard();
    await vi.advanceTimersByTimeAsync(5 * 60_000);

    card.hass = createHass(DENVER);
    await settle(card);
    await vi.advanceTimersByTimeAsync(40 * 60_000);

    const places = loadModel.mock.calls.map(([place]) => place);
    expect(places.filter((place) => place.latitude === 46.53)).toHaveLength(1);
  });

  it("says that it is loading while the stored weather is old", async () => {
    loadModel.mockResolvedValue({
      timeZone: "America/Detroit",
      hours: SAMPLE_READINGS.forecastHours,
    });
    const options = { past_source: "open_meteo", weekly_target: 9 };
    const first = await showCard({ ...options, weekly_target_unit: "in" });
    first.remove();
    PrecipitationCard.feeds = createFeeds();
    vi.setSystemTime(new Date("2026-12-26T14:00:00Z"));
    let fail: (error: Error) => void = () => undefined;
    loadModel.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );

    const card = await showCard({ ...options, weekly_target_unit: "in" });

    // The observations end at 13:00 of the day before, and it is 9:00.
    expect(textOf(card, ".day.today .value")).toBe("…");
    expect(textOf(card, ".day.today .temperature")).toBe("…");
    expect(textOf(card, ".readout .high-and-low")).toBe("Temp loading…");
    expect(textOf(card, ".readout .rain")).toMatch(/^Rain loading…, /);
    expect(textOf(card, ".verdict")).toBe("Loading new weather…");

    fail(new RequestError("No answer", null));
    await settle(card);
    expect(textOf(card, ".day.today .value")).toBe("?");
    expect(textOf(card, ".day.today .temperature")).toBe("?");
    expect(textOf(card, ".readout .high-and-low")).toBe("Temp unknown");
    expect(textOf(card, ".readout .rain")).toMatch(/^Rain unknown until 7 AM/);
    expect(textOf(card, ".verdict")).toMatch(/^Cannot compare /);
  });

  it("does not say so during the usual update", async () => {
    // No service reported the first hour of yesterday.
    const missing = new Date("2026-12-24T00:00:00Z").getTime();
    loadModel.mockResolvedValue({
      timeZone: "Europe/London",
      hours: SAMPLE_READINGS.forecastHours.map((hour) =>
        hour.start.getTime() === missing ? { ...hour, waterMm: null } : hour,
      ),
    });
    const card = await showCard({
      weekly_target: 9,
      weekly_target_unit: "in",
    });
    const text = textOf(card, ".card-content");
    expect(textOf(card, ".verdict")).toMatch(/^Cannot compare /);
    loadModel.mockReturnValue(new Promise(() => undefined));

    await vi.advanceTimersByTimeAsync(30 * 60_000);
    await card.updateComplete;

    expect(loadModel).toHaveBeenCalledTimes(2);
    expect(textOf(card, ".card-content")).toBe(text);
  });

  it("is there at once after a reload of the page", async () => {
    const first = await showCard();
    first.remove();
    PrecipitationCard.feeds = createFeeds();

    const card = await showCard();

    expect(loadModel).toHaveBeenCalledTimes(1);
    expect(card.shadowRoot?.querySelectorAll(".day")).toHaveLength(18);
  });
});

describe("The button of the card", () => {
  function findButton(card: PrecipitationCard): HTMLButtonElement | null {
    return card.shadowRoot?.querySelector(".refresh") ?? null;
  }

  function isInactive(card: PrecipitationCard): boolean {
    return findButton(card)?.getAttribute("aria-disabled") === "true";
  }

  it("loads the weather at once", async () => {
    const card = await showCard({ refresh_hours: 24 });
    expect(textOf(card, ".refresh")).toBe("Refresh now");

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    findButton(card)?.click();
    await settle(card);

    expect(loadModel).toHaveBeenCalledTimes(2);
    expect(textOf(card, ".as-of")).toBe("As of Dec 25, 2026, 2:05 PM");
  });

  it("tells that it does nothing while new weather is on its way", async () => {
    const card = await showCard();
    expect(isInactive(card)).toBe(false);

    let answer: () => void = () => undefined;
    loadModel.mockReturnValue(
      new Promise((resolve) => {
        const hours = SAMPLE_READINGS.forecastHours;
        answer = () => {
          resolve({ timeZone: "Europe/London", hours });
        };
      }),
    );
    findButton(card)?.click();
    await settle(card);
    expect(isInactive(card)).toBe(true);

    answer();
    await settle(card);
    expect(isInactive(card)).toBe(false);
  });

  it("is there after a failure, but not before the first answer", async () => {
    let fail: (error: Error) => void = () => undefined;
    loadModel.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const card = await showCard();
    expect(findButton(card)).toBeNull();

    fail(new RequestError("No answer", null));
    await settle(card);
    findButton(card)?.click();
    await settle(card);

    expect(card.shadowRoot?.querySelectorAll(".day")).toHaveLength(18);
  });
});

describe("The credits of the card", () => {
  async function showWeather(
    changes: Partial<Weather>,
    options: Readonly<Record<string, unknown>> = {},
  ) {
    PrecipitationCard.feeds = null;
    const card = await showCard(options);
    card.weather = { ...createWeather(SAMPLE_READINGS), ...changes };
    await card.updateComplete;
    return card;
  }

  it("link to each service whose data the card shows", async () => {
    const card = await showWeather({});

    expect(textOf(card, ".credits")).toBe(
      "Weather data by Open-Meteo.com, National Weather Service, Iowa State " +
        "University, ACIS, and CoCoRaHS",
    );
    const links = [
      ...(card.shadowRoot?.querySelectorAll<HTMLAnchorElement>(".credits a") ??
        []),
    ].map((link) => link.getAttribute("href"));
    expect(links).toEqual(Object.values(SERVICES).map(({ url }) => url));
  });

  it("name only the services that gave data", async () => {
    const card = await showWeather({ sources: ["openMeteo"] });

    expect(textOf(card, ".credits")).toBe("Weather data by Open-Meteo.com");
  });

  it("tell which service did not answer", async () => {
    const card = await showWeather({ failedSources: ["iowaState", "acis"] });

    expect(textOf(card, ".notice")).toBe(
      "No answer from Iowa State University and ACIS, so some amounts can be " +
        "less exact.",
    );
  });

  it.each([
    [["acis"], null],
    [
      ["iowaState", "acis"],
      "No answer from Iowa State University, so some amounts can be less exact.",
    ],
  ] as const)(
    "do not tell that ACIS did not answer when %j failed, and the card shows only the summary",
    async (failedSources, notice) => {
      const onlySummary = { show_snow: false, show_rain: false };
      const card = await showWeather({ failedSources }, onlySummary);

      expect(textOf(card, ".notice")).toBe(notice);
    },
  );

  it.each(["show_snow", "show_rain"])(
    "tell that ACIS did not answer with only %s",
    async (option) => {
      const allOff = { show_snow: false, show_rain: false };
      const options = { ...allOff, show_watering: false, [option]: true };
      const card = await showWeather({ failedSources: ["acis"] }, options);

      expect(textOf(card, ".notice")).toContain("No answer from ACIS");
    },
  );
});
