/**
 * Tests that the browser keeps the last weather, and that the card works when
 * the browser cannot.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WeatherStorage } from "../src/weather-storage";
import { SAMPLE_NOW, SAMPLE_READINGS, createWeather } from "./sample-readings";

const BUFFALO = "42.94,-78.73";
const DENVER = "39.85,-104.66";
const DAY_MS = 24 * 3_600_000;
const WEATHER = createWeather(SAMPLE_READINGS);

const storage = new WeatherStorage(() => localStorage);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: SAMPLE_NOW });
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("WeatherStorage", () => {
  it("returns the same weather after a reload", () => {
    storage.write(BUFFALO, WEATHER);

    expect(storage.read(BUFFALO)).toEqual(WEATHER);
    expect(storage.read(DENVER)).toBeNull();
  });

  it("forgets the weather after a week", () => {
    storage.write(BUFFALO, WEATHER);

    vi.setSystemTime(SAMPLE_NOW.getTime() + 7 * DAY_MS);
    expect(storage.read(BUFFALO)).toEqual(WEATHER);
    vi.setSystemTime(SAMPLE_NOW.getTime() + 7 * DAY_MS + 1);
    expect(storage.read(BUFFALO)).toBeNull();
  });

  it("does not trust weather from the future", () => {
    storage.write(BUFFALO, WEATHER);

    vi.setSystemTime(SAMPLE_NOW.getTime() - 1);
    expect(storage.read(BUFFALO)).toBeNull();
  });

  it("makes room by removing old and broken weather, but nothing else", () => {
    storage.write(BUFFALO, WEATHER);
    localStorage.setItem("ha-precipitation-card:weather:3:broken", "{");
    localStorage.setItem("selectedTheme", "dark");

    vi.setSystemTime(SAMPLE_NOW.getTime() + 8 * DAY_MS);
    storage.write(DENVER, { ...WEATHER, loadedAt: new Date() });

    const keys = Object.keys(localStorage).sort();
    expect(keys).toEqual([
      `ha-precipitation-card:weather:3:${DENVER}`,
      "selectedTheme",
    ]);
  });

  it("removes what an earlier version of the card kept", () => {
    const earlier = `ha-precipitation-card:weather:2:${BUFFALO}`;
    storage.write(BUFFALO, WEATHER);
    const stored = localStorage.getItem(localStorage.key(0) ?? "") ?? "";
    localStorage.setItem(earlier, stored);

    storage.write(BUFFALO, WEATHER);

    expect(Object.keys(localStorage)).toEqual([
      `ha-precipitation-card:weather:3:${BUFFALO}`,
    ]);
  });

  it("ignores broken weather", () => {
    localStorage.setItem(`ha-precipitation-card:weather:3:${BUFFALO}`, "{}");

    expect(storage.read(BUFFALO)).toBeNull();
  });

  it("works in a browser that does not allow it", () => {
    const blocked = new WeatherStorage(() => {
      throw new DOMException("Denied", "SecurityError");
    });

    expect(() => {
      blocked.write(BUFFALO, WEATHER);
    }).not.toThrow();
    expect(blocked.read(BUFFALO)).toBeNull();
  });
});
