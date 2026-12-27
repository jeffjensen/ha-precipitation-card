/**
 * Keeps the weather of each place up to date while a card shows it. All cards
 * of a page that show the same place from the same sources share one feed, so
 * that the services get each request only once.
 */
import type { Coordinates, LoadIntervals, SourceChoices } from "./config";
import { CARD_TAG } from "./constants";
import { describeLoadFailure } from "./load-failure";
import { roundPlace } from "./rounded-place";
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

/** Right after a device is online again, a request can still fail. */
const CONNECTION_DELAY_MS = 5_000;

type Listener = () => void;

/** Returns when the services know some more hours than at an earlier moment. */
function nextObservationsMs(moment: Date, hours: number): number {
  const knownUntil = endOfObservations(moment);
  return knownUntil.getTime() + hours * HOUR_MS + OBSERVATION_DELAY_MS;
}

export class WeatherFeed {
  readonly #place: Coordinates;
  readonly #choices: SourceChoices;
  readonly #key: string;
  readonly #loader: WeatherLoader;
  readonly #storage: WeatherStorage;
  readonly #listeners = new Map<Listener, LoadIntervals>();
  readonly #spreadMs = Math.random() * LONGEST_SPREAD_MS;
  #weather: Weather | null;
  #failure: string | null = null;
  #isLoading = false;
  #lastAttemptMs: number | null = null;
  /** When to ask again because the device is online again. */
  #connectedMs = 0;
  /**
   * How many answers in a row missed a service. An attempt without an answer of
   * Open-Meteo does not count, because it asks no other service.
   */
  #incompleteAnswers = 0;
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
    // Home Assistant takes the cards off a page that is hidden for 5 minutes,
    // so the feed listens without them too. It lives as long as the page.
    window.addEventListener("online", this.#askWhenConnected);
  }

  /** The last weather, or `null` before the first one. */
  get weather(): Weather | null {
    return this.#weather;
  }

  /** Whether new weather is on its way. */
  get isLoading(): boolean {
    return this.#isLoading;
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
   * @param intervals how often the listener wants new weather. When the
   *   listeners differ, the shortest intervals count.
   * @returns a function that removes the listener
   */
  subscribe(listener: Listener, intervals: LoadIntervals): () => void {
    this.#listeners.set(listener, intervals);
    if (this.#listeners.size === 1) {
      document.addEventListener("visibilitychange", this.#refreshIfDue);
    }
    // This listener can want new weather sooner than the earlier ones.
    this.#refreshIfDue();
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) {
        document.removeEventListener("visibilitychange", this.#refreshIfDue);
        clearTimeout(this.#timer);
      }
    };
  }

  /** Loads the weather without a wait, unless it is already on its way. */
  refreshNow(): void {
    if (this.#isLoading) {
      return;
    }
    // Whoever asks does not want the longer waits after the failures before.
    this.#incompleteAnswers = 0;
    void this.#refresh();
  }

  #shortestIntervals(): LoadIntervals {
    const all = [...this.#listeners.values()];
    return {
      refreshHours: Math.min(...all.map(({ refreshHours }) => refreshHours)),
      retryMinutes: Math.min(...all.map(({ retryMinutes }) => retryMinutes)),
    };
  }

  /**
   * Returns when to ask again after a failure. A failure from before the
   * device was online again needs no long wait. While Open-Meteo answers, the
   * card has weather, so each wait for the other services is twice as long as
   * the one before, up to the usual one.
   */
  #retryMs(startMs: number, usualMs: number, retryMinutes: number): number {
    const waitMs = retryMinutes * MINUTE_MS;
    const doublings = Math.max(0, this.#incompleteAnswers - 1);
    const retryMs = this.hasFailed
      ? startMs + waitMs
      : Math.min(usualMs, startMs + waitMs * 2 ** doublings);
    const isConnectionNewer = startMs < this.#connectedMs;
    return isConnectionNewer ? Math.min(retryMs, this.#connectedMs) : retryMs;
  }

  #dueInMs(): number {
    const now = Date.now();
    const { refreshHours, retryMinutes } = this.#shortestIntervals();
    const failed = this.hasFailed || this.#weather?.failedSources.length;
    const loadedAt = this.#weather?.loadedAt ?? new Date(0);
    // A new page knows only the attempt that gave the stored weather.
    const attemptMs = this.#lastAttemptMs ?? loadedAt.getTime();
    const startMs = failed ? attemptMs : loadedAt.getTime();
    if (startMs > now) {
      // Someone corrected the clock of the computer. A wait until the wrong
      // time could take days, or be longer than a timer can be.
      return 0;
    }
    const usualMs = nextObservationsMs(loadedAt, refreshHours) + this.#spreadMs;
    const dueMs = failed
      ? this.#retryMs(startMs, usualMs, retryMinutes)
      : usualMs;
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

  readonly #askWhenConnected = (): void => {
    this.#connectedMs = Date.now() + CONNECTION_DELAY_MS;
    if (this.#listeners.size > 0) {
      this.#refreshIfDue();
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
    this.#notify();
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
      const isIncomplete = this.#weather?.failedSources.length;
      this.#incompleteAnswers = isIncomplete ? this.#incompleteAnswers + 1 : 0;
    } catch (error) {
      console.warn(`${CARD_TAG}: Could not load the weather.`, error);
      this.#failure = describeLoadFailure(error);
    } finally {
      this.#isLoading = false;
      this.#notify();
      this.#wait(this.#dueInMs());
    }
  }

  #notify(): void {
    for (const listener of this.#listeners.keys()) {
      listener();
    }
  }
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
  feedFor(exactPlace: Coordinates, choices: SourceChoices): WeatherFeed {
    const place = roundPlace(exactPlace);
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
