/**
 * Keeps the last weather of each place in the browser, so that the card shows
 * it at once after a reload, and asks the services less often.
 */
import type {
  HourlyWeather,
  PrecipitationKind,
  Readings,
} from "./precipitation";
import type { Weather } from "./weather-loader";

const KEY_FAMILY = "ha-precipitation-card:weather:";

/**
 * The number changes with the form and the meaning of the data, so that no card
 * misreads it.
 */
const KEY_PREFIX = `${KEY_FAMILY}4:`;

/** The weather of a place that no card shows any more is of no use. */
const MAX_AGE_MS = 7 * 24 * 3_600_000;

/** An hour as a short list, because the browser has little room. */
type StoredHour = readonly [
  startMs: number,
  waterMm: number | null,
  temperatureC: number | null,
  kind: PrecipitationKind | null,
];

type StoredAmounts = readonly (readonly [date: string, amount: number])[];

interface StoredWeather extends Omit<Weather, "loadedAt" | "readings"> {
  readonly loadedAt: number;
  readonly timeZone: string;
  readonly observedUntil: number;
  readonly observedHours: readonly StoredHour[];
  readonly observedWaterMm: StoredAmounts;
  readonly measuredSnowCm: StoredAmounts;
  readonly forecastHours: readonly StoredHour[];
}

function packHour(hour: HourlyWeather): StoredHour {
  return [hour.start.getTime(), hour.waterMm, hour.temperatureC, hour.kind];
}

function unpackHour([startMs, waterMm, temperatureC, kind]: StoredHour) {
  return { start: new Date(startMs), waterMm, temperatureC, kind };
}

function pack({ loadedAt, readings, ...rest }: Weather): StoredWeather {
  return {
    ...rest,
    loadedAt: loadedAt.getTime(),
    timeZone: readings.timeZone,
    observedUntil: readings.observedUntil.getTime(),
    observedHours: readings.observedHours.map(packHour),
    observedWaterMm: [...readings.observedWaterMm],
    measuredSnowCm: [...readings.measuredSnowCm],
    forecastHours: readings.forecastHours.map(packHour),
  };
}

function unpack(stored: StoredWeather): Weather {
  const readings: Readings = {
    timeZone: stored.timeZone,
    observedUntil: new Date(stored.observedUntil),
    observedHours: stored.observedHours.map(unpackHour),
    observedWaterMm: new Map(stored.observedWaterMm),
    measuredSnowCm: new Map(stored.measuredSnowCm),
    forecastHours: stored.forecastHours.map(unpackHour),
  };
  return {
    loadedAt: new Date(stored.loadedAt),
    readings,
    sources: stored.sources,
    failedSources: stored.failedSources,
    town: stored.town,
  };
}

/**
 * Every method works without the storage of the browser, which can be full or
 * turned off. The card then only loads the weather more often.
 */
export class WeatherStorage {
  /** Returns the storage. Some browsers throw an error instead. */
  readonly #open: () => Storage;

  constructor(open: () => Storage) {
    this.#open = open;
  }

  /** Returns the last weather, or `null` when there is none of this week. */
  read(feedKey: string): Weather | null {
    try {
      return this.#readRecent(this.#open(), KEY_PREFIX + feedKey);
    } catch {
      return null;
    }
  }

  write(feedKey: string, weather: Weather): void {
    try {
      const storage = this.#open();
      this.#removeOld(storage);
      storage.setItem(KEY_PREFIX + feedKey, JSON.stringify(pack(weather)));
    } catch {
      // The card still has the weather until the user leaves the page.
    }
  }

  #readRecent(storage: Storage, key: string): Weather | null {
    const text = storage.getItem(key);
    if (text === null) {
      return null;
    }
    const weather = unpack(JSON.parse(text) as StoredWeather);
    const ageMs = Date.now() - weather.loadedAt.getTime();
    // A negative age means that someone corrected the clock of the computer.
    return ageMs >= 0 && ageMs <= MAX_AGE_MS ? weather : null;
  }

  #removeOld(storage: Storage): void {
    const keys = Array.from({ length: storage.length }, (_, index) =>
      storage.key(index),
    );
    for (const key of keys) {
      if (key?.startsWith(KEY_FAMILY) && !this.#isUsable(storage, key)) {
        storage.removeItem(key);
      }
    }
  }

  #isUsable(storage: Storage, key: string): boolean {
    const isCurrentForm = key.startsWith(KEY_PREFIX);
    try {
      return isCurrentForm && this.#readRecent(storage, key) !== null;
    } catch {
      return false;
    }
  }
}
