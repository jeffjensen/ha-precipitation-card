/**
 * The entry point of the bundle: registers the card with the browser and with
 * Home Assistant's card picker.
 */
import { version } from "../package.json";
import {
  CARD_DESCRIPTION,
  CARD_NAME,
  CARD_TAG,
  DOCUMENTATION_URL,
} from "./constants";
import { PrecipitationCard } from "./precipitation-card";

// A dashboard can load the file twice, such as from two resource entries, and
// the browser rejects a second registration of the same name.
if (!customElements.get(CARD_TAG)) {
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
