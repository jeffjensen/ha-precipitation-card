/**
 * Names the place of the weather, so that the user can tell several cards
 * apart.
 */
import type { Coordinates } from "./config";
import { TEXT } from "./constants";
import type { FrontendLocale, HomeAssistant } from "./home-assistant";
import { numberLocale } from "./number-locale";
import { PLACE_DECIMALS, roundPlace } from "./rounded-place";

function writeCoordinates(
  { latitude, longitude }: Coordinates,
  locale: FrontendLocale,
): string {
  const degrees = new Intl.NumberFormat(numberLocale(locale), {
    minimumFractionDigits: PLACE_DECIMALS,
    maximumFractionDigits: PLACE_DECIMALS,
  });
  const north = TEXT.latitude(
    degrees.format(Math.abs(latitude)),
    latitude >= 0,
  );
  const east = TEXT.longitude(
    degrees.format(Math.abs(longitude)),
    longitude >= 0,
  );
  return `${north}, ${east}`;
}

/**
 * Returns the town. Without one, the home has its name in Home Assistant,
 * because its coordinates would tell everyone who sees the card where it is.
 * A place in the options with the same rounded coordinates has that name too.
 *
 * @param town the town that a weather service named, or `null`
 * @param location the place in the options, or `null` for the home
 */
export function describePlace(
  town: string | null,
  location: Coordinates | null,
  { config, locale }: HomeAssistant,
): string {
  if (town !== null) {
    return town;
  }
  if (location === null) {
    return config.location_name;
  }
  // Rounded like this, places with the same weather are equal.
  const place = roundPlace(location);
  const home = roundPlace(config);
  const isHome =
    place.latitude === home.latitude && place.longitude === home.longitude;
  return isHome ? config.location_name : writeCoordinates(place, locale);
}
