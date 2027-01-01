/**
 * Turns the readings into everything that the card shows, so that the element
 * itself has only to draw it.
 */
import { type CalendarDate, addDays, localDate } from "./calendar";
import { type Panel, type PanelKind, createPanel } from "./chart-model";
import type { CardOptions } from "./config";
import { TEXT } from "./constants";
import { type DayTemperature, temperatureOfDay } from "./daily-temperatures";
import { dailyPrecipitation, startOfForecast } from "./daily-totals";
import { type DayDescription, DayDescriber } from "./day-description";
import type { HomeAssistant } from "./home-assistant";
import type { DayPrecipitation, Readings } from "./precipitation";
import { writeHour } from "./time-format";
import {
  AmountFormat,
  MM_PER_INCH,
  TemperatureFormat,
  type Units,
  resolveUnits,
} from "./units";
import {
  COMING_DAYS_AFTER_TODAY,
  PAST_DAYS_BEFORE_TODAY,
  sumWater,
} from "./watering";
import { type WateringSummary, summarizeWatering } from "./watering-summary";

/** The high and the low of a day, as texts. */
export interface TemperatureText {
  /**
   * One label for each of the temperature rows: a number without its unit, `?`,
   * or `…` when it is on its way.
   */
  readonly labels: readonly string[];
  /** Both temperatures with their unit, or why there are none. */
  readonly description: string;
}

/** One column of the chart. */
export interface DayColumn {
  readonly date: CalendarDate;
  /** One letter, or as short as the language allows. */
  readonly weekday: string;
  readonly dayOfMonth: string;
  readonly isToday: boolean;
  readonly description: DayDescription;
  /** `null` when the options leave it out. */
  readonly temperature: TemperatureText | null;
}

export interface CardView {
  readonly today: CalendarDate;
  /** The moment from which the forecast counts. */
  readonly forecastFrom: Date;
  readonly days: readonly DayColumn[];
  /** Empty for a card that shows only the summary for watering. */
  readonly panels: readonly Panel[];
  /** The titles of the rows below the dates. The options can leave them out. */
  readonly temperatureRows: readonly string[];
  /** `null` when the options leave it out. */
  readonly watering: WateringSummary | null;
}

/** About an inch a week, as a round number in each unit. */
const DEFAULT_WEEKLY_TARGET_MM: Readonly<Record<Units, number>> = {
  inches: MM_PER_INCH,
  metric: 25,
};

/** Returns the kinds that the card shows, from the top down. */
function panelKinds({
  showSnow,
  showRain,
  topChart,
}: CardOptions): PanelKind[] {
  const order: PanelKind[] =
    topChart === "rain" ? ["rain", "snow"] : ["snow", "rain"];
  return order.filter((kind) => (kind === "snow" ? showSnow : showRain));
}

/**
 * Writes only the day, in the numerals and the calendar of the language. In
 * some languages, such as Japanese, the whole text has one more character.
 */
function writeDayOfMonth(
  date: CalendarDate,
  format: Intl.DateTimeFormat,
): string {
  const parts = format.formatToParts(new Date(date));
  return parts.find(({ type }) => type === "day")?.value ?? "";
}

/**
 * Writes the high and the low of a day.
 *
 * @param isOnItsWay whether new weather can still tell an unknown temperature
 */
function writeTemperature(
  temperature: DayTemperature | null,
  format: TemperatureFormat,
  isOnItsWay: boolean,
): TemperatureText {
  if (temperature) {
    const { highC, lowC } = temperature;
    const high = format.withUnit(highC);
    const low = format.withUnit(lowC);
    return {
      labels: [format.number(highC), format.number(lowC)],
      description: TEXT.highAndLow(high, low),
    };
  }
  const label = isOnItsWay ? TEXT.loadingLabel : TEXT.unknownLabel;
  return {
    labels: [label, label],
    description: isOnItsWay ? TEXT.loadingAmount : TEXT.unknown,
  };
}

/**
 * Creates the view.
 *
 * @param now the present, which decides what is over
 * @param isLoading whether newer readings are on their way
 */
export function createCardView(
  readings: Readings,
  options: CardOptions,
  hass: HomeAssistant,
  now: Date,
  isLoading: boolean,
): CardView {
  const { locale } = hass;
  const { timeZone } = readings;
  const today = localDate(now, timeZone);
  const homeAssistantUnit = hass.config.unit_system.accumulated_precipitation;
  const units = resolveUnits(options.units, homeAssistantUnit);
  const snowFormat = new AmountFormat("snow", units, locale);
  const waterFormat = new AmountFormat("water", units, locale);

  // The watering summary needs its days even when the chart shows fewer.
  const range = {
    daysBack: Math.max(options.daysBack, PAST_DAYS_BEFORE_TODAY),
    daysAhead: Math.max(options.daysAhead, COMING_DAYS_AFTER_TODAY),
  };
  const { coldestRainC, intervals } = options;
  const { refreshHours } = intervals;
  const allDays = dailyPrecipitation(
    readings,
    now,
    range,
    coldestRainC,
    refreshHours,
  );
  const first = addDays(today, -options.daysBack);
  const last = addDays(today, options.daysAhead);
  const days = allDays.filter(({ date }) => date >= first && date <= last);
  const daysOfMonth = new Intl.DateTimeFormat(locale.language, {
    day: "numeric",
    timeZone: "UTC",
  });

  // Someone who turned one kind off does not want to see it in the other one.
  const showsEquivalents =
    options.showEquivalents && options.showSnow && options.showRain;
  const forecastFrom = startOfForecast(readings, now, refreshHours);
  const hours = {
    observedUntil: writeHour(readings.observedUntil, timeZone, hass),
    forecastFrom: writeHour(forecastFrom, timeZone, hass),
  };
  const describer = new DayDescriber(
    today,
    locale,
    snowFormat,
    waterFormat,
    showsEquivalents,
    hours,
    isLoading,
  );
  const weekdays = new Intl.DateTimeFormat(locale.language, {
    weekday: "narrow",
    timeZone: "UTC",
  });
  const { showTemperatures } = options;
  const temperatureFormat = new TemperatureFormat(units, locale);
  const temperatureOf = ({ date, hasGap }: DayPrecipitation) =>
    writeTemperature(
      temperatureOfDay(date, readings, forecastFrom),
      temperatureFormat,
      isLoading && hasGap,
    );
  const forecastDate = localDate(forecastFrom, timeZone);
  const unreportedSince =
    forecastDate === addDays(today, -1)
      ? TEXT.sinceYesterday(hours.forecastFrom)
      : TEXT.since(hours.forecastFrom, describer.title(forecastDate));
  const watering = summarizeWatering(
    sumWater(allDays, today),
    options.weeklyTargetMm ?? DEFAULT_WEEKLY_TARGET_MM[units],
    waterFormat,
    unreportedSince,
    isLoading && allDays.some(({ hasGap }) => hasGap),
  );

  return {
    today,
    forecastFrom,
    days: days.map((day) => ({
      date: day.date,
      weekday: weekdays.format(new Date(day.date)),
      dayOfMonth: writeDayOfMonth(day.date, daysOfMonth),
      isToday: day.date === today,
      description: describer.describe(day),
      temperature: showTemperatures ? temperatureOf(day) : null,
    })),
    panels: panelKinds(options).map((kind) => {
      const isSnow = kind === "snow";
      const format = isSnow ? snowFormat : waterFormat;
      const otherFormat = isSnow ? waterFormat : snowFormat;
      const equivalentFormat = showsEquivalents ? otherFormat : null;
      return createPanel(kind, days, format, equivalentFormat, isLoading);
    }),
    temperatureRows: showTemperatures ? TEXT.temperatureRows : [],
    watering: options.showWatering ? watering : null,
  };
}
