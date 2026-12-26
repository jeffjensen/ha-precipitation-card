/**
 * Keeps the weather of each place up to date while a card shows it. All cards
 * of a page that show the same place from the same sources share one feed, so
 * that the services get each request only once.
 */
import type { Coordinates, SourceChoices } from "./config";
import { CARD_TAG } from "./constants";
import { describeLoadFailure } from "./load-failure";
import {
  OBSERVATION_DELAY_MS,
  type Weather,
  type WeatherLoader,
  endOfObservations,
} from "./weather-loader";
import type { WeatherStorage } from "./weather-storage";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Without this, all open pages would ask the free services at once. */
const LONGEST_SPREAD_MS = 5 * MINUTE_MS;

/** How long to wait after a service failed. */
const RETRY_MS = 10 * MINUTE_MS;

/** Two decimals are about 1 km, which is finer than the data. */
const DECIMALS = 2;

type Listener = () => void;

/** Returns when the services know one more hour than at an earlier moment. */
function nextObservationsMs(moment: Date): number {
  const knownUntil = endOfObservations(moment);
  return knownUntil.getTime() + HOUR_MS + OBSERVATION_DELAY_MS;
}

export class WeatherFeed {
  readonly #place: Coordinates;
  readonly #choices: SourceChoices;
  readonly #key: string;
  readonly #loader: WeatherLoader;
  readonly #storage: WeatherStorage;
  readonly #listeners = new Set<Listener>();
  readonly #spreadMs = Math.random() * LONGEST_SPREAD_MS;
  #weather: Weather | null;
  #failure: string | null = null;
  #isLoading = false;
  #lastAttemptMs: number | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    place: Coordinates,
    choices: SourceChoices,
    key: string,
    loader: WeatherLoader,
    storage: WeatherStorage,
  ) {
    this.#place = place;
    this.#choices = choices;
    this.#key = key;
    this.#loader = loader;
    this.#storage = storage;
    this.#weather = storage.read(key);
  }

  /** The last weather, or `null` before the first one. */
  get weather(): Weather | null {
    return this.#weather;
  }

  /** Whether the last attempt to load the weather failed. */
  get hasFailed(): boolean {
    return this.#failure !== null;
  }

  /** Why the last attempt failed, or `null`. */
  get failure(): string | null {
    return this.#failure;
  }

  /**
   * Calls the listener after each change, and keeps the weather up to date
   * until the listener leaves.
   *
   * @returns a function that removes the listener
   */
  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    if (this.#listeners.size === 1) {
      document.addEventListener("visibilitychange", this.#refreshIfDue);
      this.#refreshIfDue();
    }
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) {
        document.removeEventListener("visibilitychange", this.#refreshIfDue);
        clearTimeout(this.#timer);
      }
    };
  }

  #dueInMs(): number {
    const now = Date.now();
    const failed = this.hasFailed || this.#weather?.failedSources.length;
    const loadedAt = this.#weather?.loadedAt ?? new Date(0);
    const startMs = failed ? (this.#lastAttemptMs ?? 0) : loadedAt.getTime();
    if (startMs > now) {
      // Someone corrected the clock of the computer. A wait until the wrong
      // time could take days, or be longer than a timer can be.
      return 0;
    }
    const dueMs = failed
      ? startMs + RETRY_MS
      : nextObservationsMs(loadedAt) + this.#spreadMs;
    return Math.max(0, dueMs - now);
  }

  /** Nobody looks at a hidden page, so it waits until the page is visible. */
  readonly #refreshIfDue = (): void => {
    if (this.#isLoading || document.visibilityState === "hidden") {
      return;
    }
    const dueInMs = this.#dueInMs();
    if (dueInMs === 0) {
      void this.#refresh();
    } else {
      this.#wait(dueInMs);
    }
  };

  #wait(delayMs: number): void {
    clearTimeout(this.#timer);
    if (this.#listeners.size > 0) {
      this.#timer = setTimeout(this.#refreshIfDue, delayMs);
    }
  }

  async #refresh(): Promise<void> {
    this.#isLoading = true;
    this.#lastAttemptMs = Date.now();
    try {
      const updates = this.#loader.load(
        this.#place,
        this.#choices,
        new Date(),
        this.#weather,
      );
      for await (const weather of updates) {
        this.#weather = weather;
        this.#failure = null;
        this.#notify();
      }
      if (this.#weather) {
        this.#storage.write(this.#key, this.#weather);
      }
    } catch (error) {
      console.warn(`${CARD_TAG}: Could not load the weather.`, error);
      this.#failure = describeLoadFailure(error);
      this.#notify();
    } finally {
      this.#isLoading = false;
      this.#wait(this.#dueInMs());
    }
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }
}

function round(degrees: number): number {
  return Number(degrees.toFixed(DECIMALS));
}

export class WeatherFeeds {
  readonly #loader: WeatherLoader;
  readonly #storage: WeatherStorage;
  readonly #feeds = new Map<string, WeatherFeed>();

  constructor(loader: WeatherLoader, storage: WeatherStorage) {
    this.#loader = loader;
    this.#storage = storage;
  }

  /**
   * Returns the feed of a place. It rounds the place, so that the services do
   * not learn the exact location.
   *
   * Other choices have a feed of their own, so that a card never shows stored
   * data of a service that its user turned off.
   */
  feedFor(
    { latitude, longitude }: Coordinates,
    choices: SourceChoices,
  ): WeatherFeed {
    const place = { latitude: round(latitude), longitude: round(longitude) };
    const { forecast, past, snow } = choices;
    const key = [place.latitude, place.longitude, forecast, past, snow].join();
    const existing = this.#feeds.get(key);
    if (existing) {
      return existing;
    }
    const feed = new WeatherFeed(
      place,
      choices,
      key,
      this.#loader,
      this.#storage,
    );
    this.#feeds.set(key, feed);
    return feed;
  }
}
