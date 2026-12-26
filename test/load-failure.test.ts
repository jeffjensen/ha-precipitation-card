/**
 * Tests what the card says about the cause when it cannot load the weather.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { describeLoadFailure } from "../src/load-failure";
import { RequestError } from "../src/sources/json-request";
import { UnknownTimeZoneError } from "../src/sources/open-meteo";

function setOnline(isOnline: boolean): void {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(isOnline);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("describeLoadFailure", () => {
  const noAnswer = new RequestError("No answer", null);

  it.each([
    [
      "no answer",
      noAnswer,
      "Open-Meteo did not answer. The internet connection or the service can " +
        "be down.",
    ],
    [
      "an error",
      new RequestError("An error", 503),
      "Open-Meteo answered with the error 503.",
    ],
    [
      "the first of the errors",
      new RequestError("An error", 400),
      "Open-Meteo answered with the error 400.",
    ],
    [
      "a time zone that the browser does not know",
      new UnknownTimeZoneError("Unknown"),
      "this browser does not know the time zone of the location. A newer " +
        "browser can help.",
    ],
    [
      "an answer without JSON",
      new RequestError("Not JSON", 200),
      "the card could not read the answer of Open-Meteo.",
    ],
    [
      "an answer without a needed part",
      new Error("The answer has no list precipitation."),
      "the card could not read the answer of Open-Meteo.",
    ],
  ])("explains %s", (_name, error, cause) => {
    setOnline(true);

    expect(describeLoadFailure(error)).toBe(cause);
  });

  it("blames the connection only when the browser knows that it is off", () => {
    setOnline(false);

    expect(describeLoadFailure(noAnswer)).toBe(
      "this device has no network connection.",
    );
    // An answer came, so the connection was there.
    expect(describeLoadFailure(new RequestError("An error", 503))).toBe(
      "Open-Meteo answered with the error 503.",
    );
  });
});
