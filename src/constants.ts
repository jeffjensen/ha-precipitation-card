/**
 * Every fixed name and text of the card, so each one is defined only once.
 */

/** The element name. Dashboards use it as `custom:ha-precipitation-card`. */
export const CARD_TAG = "ha-precipitation-card";

/** The name that the dashboard's card picker shows. */
export const CARD_NAME = "Precipitation history and forecast";

/** The description that the dashboard's card picker shows. */
export const CARD_DESCRIPTION =
  "Snow and rain for each of the past days, and the forecast for each.";

/** The page that the card picker links to for help. */
export const DOCUMENTATION_URL =
  "https://github.com/jeffjensen/ha-precipitation-card";

/** The names of the card's options in the dashboard configuration. */
export const OPTION = {
  location: "location",
  daysBack: "days_back",
  daysAhead: "days_ahead",
  showSnow: "show_snow",
  showRain: "show_rain",
  showWatering: "show_watering",
  units: "units",
  weeklyTarget: "weekly_target",
  weeklyTargetUnit: "weekly_target_unit",
} as const;

/** Texts that the card shows. */
export const TEXT = {
  notReady: "This card is in development and does not show weather data yet.",
  snow: "Snow",
  rain: "Rain",
  unknownLabel: "?",
  estimatePrefix: "~",
  panelTitle: (name: string, unit: string) => `${name} (${unit})`,
  invalidConfig: "The card configuration must be a set of options.",
  notWholeNumber: (option: string, max: number) =>
    `${option} must be a whole number from 0 to ${String(max)}.`,
  notBoolean: (option: string) => `${option} must be true or false.`,
  notOneOf: (option: string, values: readonly string[]) =>
    `${option} must be one of: ${values.join(", ")}.`,
  notLocation: (option: string) =>
    `${option} must have a latitude from -90 to 90 and a longitude from ` +
    "-180 to 180.",
  notPositive: (option: string) => `${option} must be a number above 0.`,
  nothingToShow: "Turn on snow or rain: set show_snow or show_rain to true.",
  targetNeedsUnit: "weekly_target needs weekly_target_unit: in or mm.",
} as const;
