/**
 * Connects a card to the weather of its place while the card is on the page.
 */
import type { ReactiveController, ReactiveControllerHost } from "lit";

import type { WeatherFeed } from "./weather-feed";

type ChangeListener = (feed: WeatherFeed) => void;

export class WeatherController implements ReactiveController {
  readonly #onChange: ChangeListener;
  #feed: WeatherFeed | null = null;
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

  /** Changes to the feed of another place. */
  follow(feed: WeatherFeed): void {
    if (feed === this.#feed) {
      return;
    }
    this.#stop();
    this.#feed = feed;
    if (this.#isConnected) {
      this.#start();
    }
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
    const feed = this.#feed;
    if (!feed) {
      return;
    }
    this.#unsubscribe = feed.subscribe(() => {
      this.#onChange(feed);
    });
    this.#onChange(feed);
  }

  #stop(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
  }
}
