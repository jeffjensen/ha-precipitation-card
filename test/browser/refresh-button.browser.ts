/**
 * Tests the button "Refresh now" in a real browser: that it keeps the focus of
 * the keyboard, and that it stays under the finger that pressed it.
 */
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PrecipitationCard } from "../../src/precipitation-card";
import { WeatherFeeds } from "../../src/weather-feed";
import type { Weather, WeatherLoader } from "../../src/weather-loader";
import { WeatherStorage } from "../../src/weather-storage";
import { SAMPLE_NOW, SAMPLE_READINGS, createWeather } from "../sample-readings";
import { findOne, placeCard, useDashboard } from "./dashboard";

const HOUR_MS = 3_600_000;

type Answer = (weather: Weather | null) => void;

/** Lets a test decide when each load ends. Without weather, the load fails. */
function useAnswers(): Answer[] {
  const answers: Answer[] = [];
  const loader = {
    async *load() {
      const weather = await new Promise<Weather | null>((resolve) => {
        answers.push(resolve);
      });
      if (!weather) {
        throw new Error("No answer");
      }
      yield weather;
    },
  } as unknown as WeatherLoader;
  // The browser keeps its storage between the tests, so this one is closed.
  const storage = new WeatherStorage(() => {
    throw new Error("Closed");
  });
  PrecipitationCard.feeds = new WeatherFeeds(loader, storage);
  return answers;
}

/** Finds the button when the card loads, or when it does not. */
function findButton(card: PrecipitationCard, isLoading: boolean) {
  return card.shadowRoot?.querySelector(
    `.refresh[aria-disabled="${String(isLoading)}"]`,
  );
}

useDashboard();

describe("The button of the card in a browser", () => {
  it("keeps the focus of the keyboard until the first weather arrives", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const answers = useAnswers();
    const card = await placeCard({ width: 440 });
    card.weather = null;
    answers.shift()?.(null);
    await expect.poll(() => findButton(card, false)).toBeTruthy();

    findOne(card, ".refresh").focus();
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => findButton(card, true)).toBeTruthy();
    // The browser takes the focus from a button only when it draws the page.
    await new Promise(requestAnimationFrame);
    expect(card.shadowRoot?.activeElement?.className).toBe("refresh");

    answers.shift()?.(createWeather(SAMPLE_READINGS));
    await expect
      .poll(() => card.shadowRoot?.querySelector(".day"))
      .toBeTruthy();
    await new Promise(requestAnimationFrame);
    expect(card.shadowRoot?.activeElement?.className).toBe("refresh");
  });

  it("is dimmed while the card loads", async () => {
    const card = await placeCard({ width: 440 });
    const button = findOne(card, ".refresh");
    expect(getComputedStyle(button).opacity).toBe("1");

    Object.assign(card, { isLoading: true });
    await card.updateComplete;
    expect(getComputedStyle(button).opacity).toBe("0.5");
  });

  it.each([280, 320, 360, 440])(
    "stays in its place while the card loads at %i pixels",
    async (width) => {
      // The last weather is 4 hours old, so some hours of today are unknown.
      vi.setSystemTime(SAMPLE_NOW.getTime() + 4 * HOUR_MS);
      const options = { weekly_target: 5, weekly_target_unit: "in" };
      const card = await placeCard({ width, options });
      const { top } = findOne(card, ".refresh").getBoundingClientRect();
      const verdict = findOne(card, ".verdict").textContent;

      Object.assign(card, { isLoading: true });
      await card.updateComplete;

      expect(findOne(card, ".verdict").textContent).not.toBe(verdict);
      expect(findOne(card, ".refresh").getBoundingClientRect().top).toBe(top);
    },
  );

  it("has no empty line for the verdict of the other state", async () => {
    vi.setSystemTime(SAMPLE_NOW.getTime() + 4 * HOUR_MS);
    const options = { weekly_target: 5, weekly_target_unit: "in" };
    const card = await placeCard({ width: 440, options });
    const verdict = findOne(card, ".verdict").getBoundingClientRect();
    const other = findOne(card, ".verdicts .room").getBoundingClientRect();

    expect(other.top).toBe(verdict.top);
  });
});
