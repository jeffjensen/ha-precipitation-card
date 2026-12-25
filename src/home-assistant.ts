/**
 * The parts of Home Assistant's dashboard interface that this card uses.
 * Home Assistant publishes no package with these types.
 */

/** The configuration that a dashboard stores for a card. */
export interface CardConfig {
  /** The card type, such as `custom:ha-precipitation-card`. */
  readonly type: string;
}

/** The size that a card asks for in a sections view. */
export interface GridOptions {
  readonly columns: number;
  readonly min_columns: number;
}

/** A card's entry in the dashboard's card picker. */
export interface CustomCardEntry {
  readonly type: string;
  readonly name: string;
  readonly description: string;
  readonly documentationURL: string;
}

/** How the user reads text and numbers, from their Home Assistant profile. */
export interface FrontendLocale {
  readonly language: string;
  /** One of the formats in the profile, such as `comma_decimal`. */
  readonly number_format: string;
}

/** The parts of Home Assistant's `hass` object that the card reads. */
export interface HomeAssistant {
  readonly config: {
    readonly unit_system: {
      /** `in` or `mm`. */
      readonly accumulated_precipitation: string;
    };
  };
  readonly locale: FrontendLocale;
}

declare global {
  interface Window {
    /** The list that Home Assistant's card picker reads. */
    customCards?: CustomCardEntry[];
  }
}
