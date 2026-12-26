/**
 * Tells from the time zone of a place whether the weather services of the
 * United States cover it. The neighbors have time zones of their own, so a
 * place outside the country never sends its location to those services.
 */

/** The states between Canada and Mexico, without Alaska and Hawaii. */
const LOWER_48 = [
  "America/Boise",
  "America/Chicago",
  "America/Denver",
  "America/Detroit",
  "America/Indiana/",
  "America/Kentucky/",
  "America/Los_Angeles",
  "America/Menominee",
  "America/New_York",
  "America/North_Dakota/",
  "America/Phoenix",
];

/**
 * American Samoa is not here, because it has no official forecast. With it, the
 * card would report after each request that the service did not answer.
 */
const ALASKA_HAWAII_AND_TERRITORIES = [
  "America/Adak",
  "America/Anchorage",
  "America/Juneau",
  "America/Metlakatla",
  "America/Nome",
  "America/Puerto_Rico",
  "America/Sitka",
  "America/St_Thomas",
  "America/Yakutat",
  "Pacific/Guam",
  "Pacific/Honolulu",
  "Pacific/Saipan",
];

/** A name that ends with a slash stands for all time zones below it. */
function isOneOf(timeZone: string, names: readonly string[]): boolean {
  return names.some((name) =>
    name.endsWith("/") ? timeZone.startsWith(name) : timeZone === name,
  );
}

export function isInLower48(timeZone: string): boolean {
  return isOneOf(timeZone, LOWER_48);
}

export function isInUnitedStates(timeZone: string): boolean {
  return (
    isInLower48(timeZone) || isOneOf(timeZone, ALASKA_HAWAII_AND_TERRITORIES)
  );
}
