/**
 * Loads the weather of a place from the best source for each part: the water of
 * the past days, the measured snow, and the forecast. Open-Meteo covers every
 * place, and fills in where another source has no data.
 */
import { type CalendarDate, localDate, startOfHour } from "./calendar";
import type { Coordinates, SourceChoices } from "./config";
import { CARD_TAG, type SERVICES } from "./constants";
import type { HourlyWeather, Readings } from "./precipitation";
import { RADAR_TIME_ZONE, loadRadarWater } from "./sources/iowa-state";
import { type ModelWeather, loadModelWeather } from "./sources/open-meteo";
import { loadSnowReports } from "./sources/snow-stations";
import { isInLower48, isInUnitedStates } from "./sources/us-time-zones";
import {
  type OfficialForecast,
  loadOfficialForecast,
} from "./sources/weather-service";

const HOUR_MS = 3_600_000;

/**
 * The time after which the services know what fell in an hour that is over. Iowa
 * State needs the longest: it updates the water of today at 10 minutes past.
 */
export const OBSERVATION_DELAY_MS = 15 * 60_000;

type DailyAmounts = ReadonlyMap<CalendarDate, number>;

/** What each source is for. Every source fails with an error. */
export interface WeatherSources {
  /** The whole time, for any place. The card shows nothing without it. */
  readonly loadModel: (place: Coordinates) => Promise<ModelWeather>;
  readonly loadForecast: (place: Coordinates) => Promise<OfficialForecast>;
  readonly loadPastWater: (
    place: Coordinates,
    now: Date,
  ) => Promise<DailyAmounts>;
  readonly loadSnowReports: (
    place: Coordinates,
    now: Date,
  ) => Promise<DailyAmounts>;
}

export const WEATHER_SOURCES: WeatherSources = {
  loadModel: loadModelWeather,
  loadForecast: loadOfficialForecast,
  loadPastWater: loadRadarWater,
  loadSnowReports,
};

export type SourceId = keyof typeof SERVICES;

export interface Weather {
  readonly loadedAt: Date;
  readonly readings: Readings;
  /** The services whose data is in the readings. */
  readonly sources: readonly SourceId[];
  /** The services that cover the place, but did not give their data. */
  readonly failedSources: readonly SourceId[];
  /** The nearest town, or `null` when no service named one. */
  readonly town: string | null;
}

/** Returns the end of the last hour that the services know. */
export function endOfObservations(now: Date): Date {
  return startOfHour(new Date(now.getTime() - OBSERVATION_DELAY_MS));
}

/** Uses the official water and temperature for each hour that has them. */
function mergeForecast(
  modelHours: readonly HourlyWeather[],
  officialHours: readonly HourlyWeather[],
): HourlyWeather[] {
  const official = new Map(
    officialHours.map((hour) => [hour.start.getTime(), hour]),
  );
  return modelHours.map((modelHour) => {
    const hour = official.get(modelHour.start.getTime());
    if (!hour) {
      return modelHour;
    }
    const temperatureC = hour.temperatureC ?? modelHour.temperatureC;
    if (hour.waterMm === null) {
      return { ...modelHour, temperatureC };
    }
    const kind = hour.kind ?? modelHour.kind;
    return { ...hour, temperatureC, kind };
  });
}

/**
 * Keeps the days that were already over, because their water is final. A day
 * must be over at the place and in the time zone of the service.
 */
function completeDays({ readings }: Weather): DailyAmounts {
  const { observedUntil, timeZone, observedWaterMm } = readings;
  const placeDate = localDate(observedUntil, timeZone);
  const radarDate = localDate(observedUntil, RADAR_TIME_ZONE);
  const isOver = (date: CalendarDate) => date < placeDate && date < radarDate;
  return new Map([...observedWaterMm].filter(([date]) => isOver(date)));
}

interface LoadedParts {
  readonly town: string | null;
  readonly forecastHours: readonly HourlyWeather[];
  readonly waterMm: DailyAmounts;
  readonly snowCm: DailyAmounts;
}

function combine(
  { timeZone, hours }: ModelWeather,
  { town, forecastHours, waterMm, snowCm }: LoadedParts,
  now: Date,
  failedSources: readonly SourceId[],
): Weather {
  const observedUntil = endOfObservations(now);
  const isPast = ({ start }: HourlyWeather) => start < observedUntil;
  const isAhead = ({ start }: HourlyWeather) =>
    start.getTime() + HOUR_MS > observedUntil.getTime();

  const sources: SourceId[] = ["openMeteo"];
  if (forecastHours.length > 0) {
    sources.push("weatherService");
  }
  if (waterMm.size > 0) {
    sources.push("iowaState");
  }
  if (snowCm.size > 0) {
    // Most stations of ACIS near a home are volunteers of CoCoRaHS, and its
    // license requires the credit.
    sources.push("acis", "cocorahs");
  }
  return {
    loadedAt: now,
    readings: {
      timeZone,
      observedUntil,
      observedHours: hours.filter(isPast),
      observedWaterMm: waterMm,
      measuredSnowCm: snowCm,
      forecastHours: mergeForecast(hours.filter(isAhead), forecastHours),
    },
    sources,
    failedSources: [...failedSources],
    town,
  };
}

export class WeatherLoader {
  readonly #sources: WeatherSources;

  constructor(sources: WeatherSources) {
    this.#sources = sources;
  }

  /**
   * Loads the weather twice: first without new snow reports, because that
   * service can take much longer than the others, and then with them.
   *
   * @param choices the services that the user chose. The loader does not ask
   *   the other ones, so they do not learn the place.
   * @param previous the last weather of the same place and choices. When a
   *   service fails, its past days come from there.
   * @throws Error when Open-Meteo gives no data
   */
  async *load(
    place: Coordinates,
    choices: SourceChoices,
    now: Date,
    previous: Weather | null,
  ): AsyncGenerator<Weather, void> {
    const model = await this.#sources.loadModel(place);
    const isInUs = isInUnitedStates(model.timeZone);
    const hasRadar = isInLower48(model.timeZone);
    const needsForecast = isInUs && choices.forecast === "auto";
    const needsPastWater = hasRadar && choices.past === "auto";
    const needsSnowReports = isInUs && choices.snow === "auto";
    const failed: SourceId[] = [];

    /** Returns `null` when the card does not need the service, or it fails. */
    const attempt = async <T>(
      source: SourceId,
      isNeeded: boolean,
      request: () => Promise<T>,
    ): Promise<T | null> => {
      if (!isNeeded) {
        return null;
      }
      try {
        return await request();
      } catch (error) {
        console.warn(`${CARD_TAG}: Could not load from ${source}.`, error);
        failed.push(source);
        return null;
      }
    };

    const snowRequest = attempt("acis", needsSnowReports, () =>
      this.#sources.loadSnowReports(place, now),
    );
    const [forecast, waterMm] = await Promise.all([
      attempt("weatherService", needsForecast, () =>
        this.#sources.loadForecast(place),
      ),
      attempt("iowaState", needsPastWater, () =>
        this.#sources.loadPastWater(place, now),
      ),
    ]);

    const previousSnowCm = previous?.readings.measuredSnowCm ?? new Map();
    const parts = {
      town: forecast?.town ?? previous?.town ?? null,
      forecastHours: forecast?.hours ?? [],
      waterMm: waterMm ?? (previous ? completeDays(previous) : new Map()),
      snowCm: previousSnowCm,
    };
    yield combine(model, parts, now, failed);

    const snowCm = (await snowRequest) ?? previousSnowCm;
    yield combine(model, { ...parts, snowCm }, now, failed);
  }
}
