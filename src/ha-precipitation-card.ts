/**
 * The entry point of the bundle: connects the card to the weather services, and
 * registers it with the browser and with Home Assistant's card picker.
 */
import { version } from "../package.json";
import {
  CARD_DESCRIPTION,
  CARD_NAME,
  CARD_TAG,
  DOCUMENTATION_URL,
} from "./constants";
import { PrecipitationCard } from "./precipitation-card";
import { WeatherFeeds } from "./weather-feed";
import { WEATHER_SOURCES, WeatherLoader } from "./weather-loader";
import { WeatherStorage } from "./weather-storage";

// A dashboard can load the file twice, such as from two resource entries, and
// the browser rejects a second registration of the same name.
if (!customElements.get(CARD_TAG)) {
  PrecipitationCard.feeds = new WeatherFeeds(
    new WeatherLoader(WEATHER_SOURCES),
    new WeatherStorage(() => window.localStorage),
  );
  customElements.define(CARD_TAG, PrecipitationCard);

  window.customCards ??= [];
  window.customCards.push({
    type: CARD_TAG,
    name: CARD_NAME,
    description: CARD_DESCRIPTION,
    documentationURL: DOCUMENTATION_URL,
  });

  console.info(`${CARD_TAG} ${version}`);
}
