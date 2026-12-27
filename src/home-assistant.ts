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

/** The element that edits one option. Each has its own settings. */
export type FormSelector =
  | { readonly text: Readonly<Record<string, never>> }
  | { readonly boolean: Readonly<Record<string, never>> }
  | { readonly location: Readonly<Record<string, never>> }
  | {
      readonly number: {
        readonly min?: number;
        readonly max?: number;
        readonly step?: number | "any";
        readonly mode?: "box" | "slider";
        readonly validation_message?: string;
      };
    }
  | {
      readonly select: {
        readonly mode: "dropdown" | "list";
        readonly options: readonly {
          readonly value: string;
          readonly label: string;
        }[];
      };
    };

/** Compares the value of another field of the form. */
export interface FieldCondition {
  readonly field: string;
  readonly operator: "exists" | "not_eq";
  readonly value?: boolean;
}

export type FormCondition =
  | FieldCondition
  | {
      readonly condition: "or";
      readonly conditions: readonly FieldCondition[];
    };

/** One option in the form of the card's editor. */
export interface FormField {
  readonly name: string;
  readonly selector: FormSelector;
  /** The value to show for an option that the configuration does not have. */
  readonly default?: boolean | number | string;
  /** The form shows the field only when every condition holds. */
  readonly visible?: readonly FormCondition[];
}

/** Fields that belong together. */
export interface FormSection {
  readonly name: string;
  readonly type: "expandable" | "grid";
  /** Keeps the values at the top of the configuration. */
  readonly flatten: true;
  readonly schema: readonly FormField[];
}

/** The description from which Home Assistant creates the card's editor. */
export interface ConfigForm {
  readonly schema: readonly (FormField | FormSection)[];
  readonly computeLabel: (item: {
    readonly name: string;
  }) => string | undefined;
  readonly computeHelper: (item: {
    readonly name: string;
  }) => string | undefined;
}

/** How the user reads text and numbers, from their Home Assistant profile. */
export interface FrontendLocale {
  readonly language: string;
  /** One of the formats in the profile, such as `comma_decimal`. */
  readonly number_format: string;
}

/** The parts of the profile that only a time needs. */
export interface ProfileLocale extends FrontendLocale {
  /** `12`, `24`, `language`, or `system` for that of the browser. */
  readonly time_format: string;
  /** `local` for that of the browser, or `server`. */
  readonly time_zone: string;
}

/** The parts of Home Assistant's `hass` object that the card reads. */
export interface HomeAssistant {
  readonly config: {
    /** The location of the home. */
    readonly latitude: number;
    readonly longitude: number;
    /** The name of the home. */
    readonly location_name: string;
    /** The time zone of the server, such as `America/Detroit`. */
    readonly time_zone: string;
    readonly unit_system: {
      /** `in` or `mm`. */
      readonly accumulated_precipitation: string;
    };
  };
  readonly locale: ProfileLocale;
}

declare global {
  interface Window {
    /** The list that Home Assistant's card picker reads. */
    customCards?: CustomCardEntry[];
  }
}
