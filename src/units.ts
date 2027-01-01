/**
 * The display units. The card stores water in millimeters, snow in centimeters,
 * and temperatures in °C, and converts a value only when it shows it.
 */
import type { FrontendLocale } from "./home-assistant";
import { numberLocale } from "./number-locale";

/**
 * Inches for everything, and °F, or millimeters of water, centimeters of snow,
 * and °C. Home Assistant has the same two sets.
 */
export type Units = "inches" | "metric";

/** The card's setting: `auto` follows Home Assistant. */
export type UnitsSetting = "auto" | Units;

/** Snow is a depth, and water is rain plus melted snow. */
export type Quantity = "water" | "snow";

export const MM_PER_INCH = 25.4;
export const CM_PER_INCH = 2.54;

/** Home Assistant's name for inches of precipitation. */
const HOME_ASSISTANT_INCHES = "in";

/** The most decimals that an axis value can need. */
const AXIS_DIGITS = 3;

interface DisplayUnit {
  readonly symbol: string;
  /** How many of the stored unit are in one display unit. */
  readonly size: number;
  readonly digits: number;
  /** The shortest axis, so that a trace does not look like a storm. */
  readonly axisMinimum: number;
}

const DISPLAY_UNITS: Record<Units, Record<Quantity, DisplayUnit>> = {
  inches: {
    water: { symbol: "in", size: MM_PER_INCH, digits: 2, axisMinimum: 0.5 },
    snow: { symbol: "in", size: CM_PER_INCH, digits: 1, axisMinimum: 2 },
  },
  metric: {
    water: { symbol: "mm", size: 1, digits: 1, axisMinimum: 10 },
    snow: { symbol: "cm", size: 1, digits: 1, axisMinimum: 5 },
  },
};

/**
 * Chooses the display units.
 *
 * @param setting the card's setting
 * @param homeAssistantUnit the unit of `accumulated_precipitation` in Home
 *   Assistant's unit system
 */
export function resolveUnits(
  setting: UnitsSetting,
  homeAssistantUnit: string,
): Units {
  if (setting !== "auto") {
    return setting;
  }
  return homeAssistantUnit === HOME_ASSISTANT_INCHES ? "inches" : "metric";
}

/** Converts and writes the amounts of one quantity for one user. */
export class AmountFormat {
  readonly unit: string;
  /** The value that every axis reaches, in the display unit. */
  readonly axisMinimum: number;
  readonly #size: number;
  readonly #smallest: number;
  readonly #amounts: Intl.NumberFormat;
  /** Rounds as `#amounts` does, in digits that `Number` can read. */
  readonly #rounded: Intl.NumberFormat;
  readonly #axisValues: Intl.NumberFormat;

  constructor(quantity: Quantity, units: Units, locale: FrontendLocale) {
    const { symbol, size, digits, axisMinimum } =
      DISPLAY_UNITS[units][quantity];
    const language = numberLocale(locale);
    this.unit = symbol;
    this.axisMinimum = axisMinimum;
    this.#size = size;
    this.#smallest = 10 ** -digits;
    this.#amounts = new Intl.NumberFormat(language, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: false,
    });
    this.#rounded = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: digits,
      useGrouping: false,
    });
    this.#axisValues = new Intl.NumberFormat(language, {
      maximumFractionDigits: AXIS_DIGITS,
      useGrouping: false,
    });
  }

  /** Converts a stored amount to the display unit. */
  toDisplay(stored: number): number {
    return stored / this.#size;
  }

  /** Rounds a stored amount to the number that the card shows for it. */
  round(stored: number): number {
    return Number(this.#rounded.format(this.toDisplay(stored))) * this.#size;
  }

  /** Writes a stored amount without its unit, such as `0.35`. */
  number(stored: number): string {
    if (stored === 0) {
      return "0";
    }
    const amount = this.toDisplay(stored);
    if (amount < this.#smallest / 2) {
      return `<${this.#amounts.format(this.#smallest)}`;
    }
    return this.#amounts.format(amount);
  }

  /** Writes a stored amount with its unit, such as `0.35 in`. */
  withUnit(stored: number): string {
    return `${this.number(stored)}\u00a0${this.unit}`;
  }

  /** Writes a value of the axis, which is already in the display unit. */
  axisValue(value: number): string {
    return this.#axisValues.format(value);
  }
}

/** Converts and writes the temperatures for one user, in whole degrees. */
export class TemperatureFormat {
  readonly unit: string;
  readonly #isFahrenheit: boolean;
  readonly #degrees: Intl.NumberFormat;

  constructor(units: Units, locale: FrontendLocale) {
    this.#isFahrenheit = units === "inches";
    this.unit = this.#isFahrenheit ? "°F" : "°C";
    this.#degrees = new Intl.NumberFormat(numberLocale(locale), {
      maximumFractionDigits: 0,
      useGrouping: false,
    });
  }

  /** Writes a temperature without its unit, such as `34`. */
  number(celsius: number): string {
    const degrees = this.#isFahrenheit ? (celsius * 9) / 5 + 32 : celsius;
    // Otherwise, the format writes a temperature just below 0 as `-0`.
    const isZero = Math.abs(degrees) < 0.5;
    return this.#degrees.format(isZero ? 0 : degrees);
  }

  /** Writes a temperature with its unit, such as `34°F`. */
  withUnit(celsius: number): string {
    return `${this.number(celsius)}${this.unit}`;
  }
}
