/**
 * The card's options: reads what the user wrote in the dashboard, fills in the
 * defaults, and explains a wrong value.
 */
import { DEFAULT_TITLE, OPTION, TEXT } from "./constants";
import { MM_PER_INCH, type UnitsSetting } from "./units";

export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

/** The first one is the default. */
export const TOP_CHARTS = ["rain", "snow"] as const;

export type TopChart = (typeof TOP_CHARTS)[number];

/** The services for the forecast, and for the water of the past days. */
export const WATER_SOURCES = ["auto", "open_meteo"] as const;
export const SNOW_SOURCES = ["auto", "estimate"] as const;

export type WaterSource = (typeof WATER_SOURCES)[number];
export type SnowSource = (typeof SNOW_SOURCES)[number];

/** Where the weather comes from. With `auto`, the place decides. */
export interface SourceChoices {
  readonly forecast: WaterSource;
  readonly past: WaterSource;
  /** `estimate` ignores the reports of measured snow. */
  readonly snow: SnowSource;
}

/** How long the card waits before it asks the services again. */
export interface LoadIntervals {
  readonly refreshHours: number;
  /** The first wait after a service failed. */
  readonly retryMinutes: number;
}

/** The options, checked and complete. */
export interface CardOptions {
  /** `null` for a card without a title. */
  readonly title: string | null;
  /** Whether to name the place of the weather. */
  readonly showLocation: boolean;
  /** `null` for the home location of Home Assistant. */
  readonly location: Coordinates | null;
  /** The default when the card shows no chart. */
  readonly daysBack: number;
  /** The default when the card shows no chart. */
  readonly daysAhead: number;
  readonly showSnow: boolean;
  readonly showRain: boolean;
  /** Which kind comes first, in the chart and in the texts. */
  readonly topChart: TopChart;
  /** Whether to show snow as rain, and rain as snow, when it shows both. */
  readonly showEquivalents: boolean;
  /** Whether to show the high and the low temperature of each day. */
  readonly showTemperatures: boolean;
  /** Whether to show the summary for watering. */
  readonly showWatering: boolean;
  readonly units: UnitsSetting;
  /**
   * `null` for the default, which is a round number in the display units, and
   * when the card does not show the summary.
   */
  readonly weeklyTargetMm: number | null;
  readonly sources: SourceChoices;
  /**
   * The coldest hour that can have rain, when a station reports less snow than
   * the water of the day would make. The default when the card shows no chart.
   */
  readonly coldestRainC: number;
  readonly intervals: LoadIntervals;
}

/** The whole numbers that the user can choose for an option. */
export interface WholeNumberLimits {
  readonly default: number;
  readonly min: number;
  readonly max: number;
}

export const DAYS_BACK: WholeNumberLimits = { default: 10, min: 0, max: 30 };
/** No weather service has a complete forecast for the 15th day everywhere. */
export const DAYS_AHEAD: WholeNumberLimits = { default: 7, min: 0, max: 14 };

/** The services know only once an hour what fell. */
export const REFRESH_HOURS: WholeNumberLimits = { default: 1, min: 1, max: 24 };
/**
 * An attempt can take more than a minute. With a shorter wait, the card would
 * ask a service that is down almost without a pause.
 */
export const RETRY_MINUTES: WholeNumberLimits = {
  default: 10,
  min: 5,
  max: 60,
};

export const UNITS_SETTINGS = ["auto", "inches", "metric"] as const;
export const TARGET_UNITS = ["in", "mm"] as const;
export const TEMPERATURE_UNITS = ["F", "C"] as const;

type TemperatureUnit = (typeof TEMPERATURE_UNITS)[number];

/** Almost all freezing rain falls in air at 23°F or warmer, which is -5°C. */
const DEFAULT_COLDEST_RAIN_C = -5;

export interface TemperatureLimits {
  readonly min: number;
  readonly max: number;
}

/** The same temperatures in both units. */
export const COLDEST_RAIN: Readonly<
  Record<TemperatureUnit, TemperatureLimits>
> = {
  F: { min: -40, max: 32 },
  C: { min: -40, max: 0 },
};

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

type RawOptions = Readonly<Record<string, unknown>>;

function isRawOptions(value: unknown): value is RawOptions {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumberWithin(value: unknown, limit: number): value is number {
  return typeof value === "number" && Math.abs(value) <= limit;
}

function toCelsius(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}

/**
 * An empty title is another way to have none, as for the other cards. In YAML,
 * a title with nothing after it is `null`.
 */
function readTitle(raw: RawOptions): string | null {
  const { [OPTION.title]: title = DEFAULT_TITLE } = raw;
  if (title === null) {
    return null;
  }
  if (typeof title !== "string") {
    throw new Error(TEXT.notText(OPTION.title));
  }
  return title.trim() === "" ? null : title;
}

/** An empty location is what the editor leaves when the user clears it. */
function readLocation(raw: RawOptions, option: string): Coordinates | null {
  const location = raw[option] ?? {};
  if (isRawOptions(location)) {
    const { latitude = null, longitude = null } = location;
    if (latitude === null && longitude === null) {
      return null;
    }
    if (
      isNumberWithin(latitude, MAX_LATITUDE) &&
      isNumberWithin(longitude, MAX_LONGITUDE)
    ) {
      return { latitude, longitude };
    }
  }
  throw new Error(TEXT.notLocation(option));
}

function readWholeNumber(
  raw: RawOptions,
  option: string,
  limits: WholeNumberLimits,
): number {
  const { min, max } = limits;
  const value = raw[option] ?? limits.default;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(TEXT.notWholeNumber(option, min, max));
  }
  return value;
}

function readBoolean(raw: RawOptions, option: string): boolean {
  const value = raw[option] ?? true;
  if (typeof value !== "boolean") {
    throw new Error(TEXT.notBoolean(option));
  }
  return value;
}

function readChoice<T extends string>(
  value: unknown,
  option: string,
  choices: readonly T[],
): T {
  const match = choices.find((choice) => choice === value);
  if (match === undefined) {
    throw new Error(TEXT.notOneOf(option, choices));
  }
  return match;
}

/**
 * Reads the target in millimeters. It has its own unit, so that it keeps its
 * meaning when the user changes the units in Home Assistant.
 */
function readWeeklyTargetMm(raw: RawOptions): number | null {
  const target = raw[OPTION.weeklyTarget] ?? null;
  if (target === null) {
    return null;
  }
  if (typeof target !== "number" || !Number.isFinite(target) || target <= 0) {
    throw new Error(TEXT.notPositive(OPTION.weeklyTarget));
  }
  const rawUnit = raw[OPTION.weeklyTargetUnit] ?? null;
  if (rawUnit === null) {
    throw new Error(TEXT.targetNeedsUnit);
  }
  const unit = readChoice(rawUnit, OPTION.weeklyTargetUnit, TARGET_UNITS);
  return unit === "in" ? target * MM_PER_INCH : target;
}

/** Reads the temperature, which has its own unit for the same reason. */
function readColdestRainC(raw: RawOptions): number {
  const temperature = raw[OPTION.coldestRain] ?? null;
  if (temperature === null) {
    return DEFAULT_COLDEST_RAIN_C;
  }
  const rawUnit = raw[OPTION.coldestRainUnit] ?? null;
  if (rawUnit === null) {
    throw new Error(TEXT.coldestRainNeedsUnit);
  }
  const unit = readChoice(rawUnit, OPTION.coldestRainUnit, TEMPERATURE_UNITS);
  const { min, max } = COLDEST_RAIN[unit];
  const isWithin =
    typeof temperature === "number" && temperature >= min && temperature <= max;
  if (!isWithin) {
    throw new Error(TEXT.notColdestRain(min, max, unit));
  }
  return unit === "F" ? toCelsius(temperature) : temperature;
}

function readSources(raw: RawOptions): SourceChoices {
  const { forecastSource, pastSource, snowSource } = OPTION;
  const forecast = raw[forecastSource] ?? "auto";
  const past = raw[pastSource] ?? "auto";
  const snow = raw[snowSource] ?? "auto";
  return {
    forecast: readChoice(forecast, forecastSource, WATER_SOURCES),
    past: readChoice(past, pastSource, WATER_SOURCES),
    snow: readChoice(snow, snowSource, SNOW_SOURCES),
  };
}

function readIntervals(raw: RawOptions): LoadIntervals {
  const { refreshHours, retryMinutes } = OPTION;
  return {
    refreshHours: readWholeNumber(raw, refreshHours, REFRESH_HOURS),
    retryMinutes: readWholeNumber(raw, retryMinutes, RETRY_MINUTES),
  };
}

/**
 * Checks the configuration from the dashboard, which can be anything that the
 * user wrote.
 *
 * @throws Error with a message for the user, when a value is wrong
 */
export function parseConfig(config: unknown): CardOptions {
  if (!isRawOptions(config)) {
    throw new Error(TEXT.invalidConfig);
  }

  const showSnow = readBoolean(config, OPTION.showSnow);
  const showRain = readBoolean(config, OPTION.showRain);
  const showsChart = showSnow || showRain;
  const showWatering = readBoolean(config, OPTION.showWatering);
  if (!showsChart && !showWatering) {
    throw new Error(TEXT.nothingToShow);
  }
  const showTitle = readBoolean(config, OPTION.showTitle);

  return {
    title: showTitle ? readTitle(config) : null,
    showLocation: readBoolean(config, OPTION.showLocation),
    location: readLocation(config, OPTION.location),
    // Without a chart, the editor hides the days and the coldest rain, so nobody
    // could correct a wrong one there.
    daysBack: showsChart
      ? readWholeNumber(config, OPTION.daysBack, DAYS_BACK)
      : DAYS_BACK.default,
    daysAhead: showsChart
      ? readWholeNumber(config, OPTION.daysAhead, DAYS_AHEAD)
      : DAYS_AHEAD.default,
    showSnow,
    showRain,
    topChart: readChoice(
      config[OPTION.topChart] ?? TOP_CHARTS[0],
      OPTION.topChart,
      TOP_CHARTS,
    ),
    showEquivalents: readBoolean(config, OPTION.showEquivalents),
    showTemperatures: readBoolean(config, OPTION.showTemperatures),
    showWatering,
    units: readChoice(
      config[OPTION.units] ?? "auto",
      OPTION.units,
      UNITS_SETTINGS,
    ),
    weeklyTargetMm: showWatering ? readWeeklyTargetMm(config) : null,
    sources: readSources(config),
    coldestRainC: showsChart
      ? readColdestRainC(config)
      : DEFAULT_COLDEST_RAIN_C,
    intervals: readIntervals(config),
  };
}
