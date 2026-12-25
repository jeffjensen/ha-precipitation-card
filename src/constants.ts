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

/** Texts that the card shows. */
export const TEXT = {
  notReady: "This card is in development and does not show weather data yet.",
  invalidConfig: "The card configuration must be a set of options.",
} as const;
