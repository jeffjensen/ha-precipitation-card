/**
 * Tests which places the weather services of the United States cover. The pairs
 * are neighbors on both sides of a border.
 */
import { expect, it } from "vitest";

import { isInLower48, isInUnitedStates } from "../../src/sources/us-time-zones";

it.each([
  ["America/New_York", "America/Toronto"],
  ["America/Los_Angeles", "America/Vancouver"],
  ["America/Los_Angeles", "America/Tijuana"],
  ["America/Denver", "America/Ciudad_Juarez"],
  ["America/Indiana/Indianapolis", "America/Winnipeg"],
  ["America/Kentucky/Louisville", "Europe/London"],
  // American Samoa has no official forecast.
  ["America/Phoenix", "Pacific/Pago_Pago"],
])("covers %s, but not %s", (inside, outside) => {
  expect(isInLower48(inside)).toBe(true);
  expect(isInUnitedStates(inside)).toBe(true);
  expect(isInLower48(outside)).toBe(false);
  expect(isInUnitedStates(outside)).toBe(false);
});

it.each([
  "America/Anchorage",
  "America/Puerto_Rico",
  "America/St_Thomas",
  "Pacific/Honolulu",
  "Pacific/Saipan",
])("knows that %s is outside the lower 48 states", (timeZone) => {
  expect(isInLower48(timeZone)).toBe(false);
  expect(isInUnitedStates(timeZone)).toBe(true);
});
