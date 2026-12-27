/**
 * Connects a card to the weather of its place while the card is on the page.
 */
import type { ReactiveController, ReactiveControllerHost } from "lit";

import type { LoadIntervals } from "./config";
import type { WeatherFeed } from "./weather-feed";

type ChangeListener = (feed: WeatherFeed) => void;

/** What the card follows, and how often it wants new weather. */
interface Subject {
  readonly feed: WeatherFeed;
  readonly intervals: LoadIntervals;
}

/** Each change of an option creates new intervals, often with equal values. */
function isSameSubject(subject: Subject, other: Subject | null): boolean {
  return (
    subject.feed === other?.feed &&
    subject.intervals.refreshHours === other.intervals.refreshHours &&
    subject.intervals.retryMinutes === other.intervals.retryMinutes
  );
}

export class WeatherController implements ReactiveController {
  readonly #onChange: ChangeListener;
  #subject: Subject | null = null;
  #isConnected = false;
  #unsubscribe: (() => void) | null = null;

  /**
   * @param onChange receives the feed when its weather changes, and when the
   *   card starts to follow it
   */
  constructor(host: ReactiveControllerHost, onChange: ChangeListener) {
    this.#onChange = onChange;
    host.addController(this);
  }

  /** Changes to the feed of another place, or to other intervals. */
  follow(feed: WeatherFeed, intervals: LoadIntervals): void {
    const subject = { feed, intervals };
    if (isSameSubject(subject, this.#subject)) {
      return;
    }
    this.#stop();
    this.#subject = subject;
    if (this.#isConnected) {
      this.#start();
    }
  }

  /** Loads the weather without a wait for the next update. */
  refreshNow(): void {
    this.#subject?.feed.refreshNow();
  }

  hostConnected(): void {
    this.#isConnected = true;
    this.#start();
  }

  hostDisconnected(): void {
    this.#isConnected = false;
    this.#stop();
  }

  #start(): void {
    if (!this.#subject) {
      return;
    }
    const { feed, intervals } = this.#subject;
    this.#unsubscribe = feed.subscribe(() => {
      this.#onChange(feed);
    }, intervals);
    this.#onChange(feed);
  }

  #stop(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
  }
}
