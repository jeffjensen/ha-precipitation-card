/**
 * Imitates the parts of a Home Assistant dashboard that change how the card
 * looks: the font, the theme, and the frame of a card. The values are those of
 * Home Assistant's frontend, release 20261125.7.
 */
import { afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import { userEvent } from "vitest/browser";

import "../../src/ha-precipitation-card";
import { CARD_TAG } from "../../src/constants";
import type { Readings } from "../../src/precipitation";
import { PrecipitationCard } from "../../src/precipitation-card";
import { SAMPLE_NOW, SAMPLE_READINGS, createWeather } from "../sample-readings";

const FONT_FOLDER = "../../node_modules/roboto-fontface/fonts/roboto";

declare module "vitest/browser" {
  interface BrowserCommands {
    /** Taps with a finger. The Vitest settings for the browser define it. */
    tap: (selector: string) => Promise<void>;
  }
}

/** The theme colors that the card uses, and the background of the dashboard. */
export const THEMES = {
  light: {
    "--primary-text-color": "#141414",
    "--secondary-text-color": "#5e5e5e",
    "--divider-color": "rgba(0, 0, 0, 0.12)",
    "--card-background-color": "#ffffff",
    "--primary-background-color": "#fafafa",
    "--primary-color": "#009ac7",
    "--text-primary-color": "#ffffff",
    "--blue-color": "#2196f3",
    "--teal-color": "#009688",
  },
  dark: {
    "--primary-text-color": "#e1e1e1",
    "--secondary-text-color": "#9b9b9b",
    "--divider-color": "rgba(225, 225, 225, 0.12)",
    "--card-background-color": "#1c1c1c",
    "--primary-background-color": "#111111",
    "--primary-color": "#009ac7",
    "--text-primary-color": "#ffffff",
    "--blue-color": "#2196f3",
    "--teal-color": "#009688",
  },
  // Light and dark share some colors, so a fixed color would fit both.
  custom: {
    "--primary-text-color": "#102030",
    "--secondary-text-color": "#405060",
    "--divider-color": "rgba(112, 0, 128, 0.5)",
    "--card-background-color": "#f0e0d0",
    "--primary-background-color": "#c0b0a0",
    "--primary-color": "#a01020",
    "--text-primary-color": "#ffee99",
    "--blue-color": "#7030c0",
    "--teal-color": "#c07010",
  },
} as const;

export type ThemeName = keyof typeof THEMES;

/** The frame that Home Assistant draws around each card, with its title. */
class HaCard extends HTMLElement {
  static readonly observedAttributes = ["header"];

  readonly #root = this.attachShadow({ mode: "open" });

  constructor() {
    super();
    this.#root.innerHTML = `
      <style>
        :host {
          display: block;
          box-sizing: border-box;
          border: 1px solid var(--divider-color);
          border-radius: 12px;
          color: var(--primary-text-color);
          background: var(--card-background-color);
        }
        .card-header {
          display: block;
          margin-block: 0;
          padding: 20px 16px 24px;
          font-size: 24px;
          font-weight: 400;
          line-height: 1.2;
          letter-spacing: -0.012em;
        }
        ::slotted(.card-content) {
          padding: 16px;
        }
        .card-header + slot::slotted(.card-content) {
          margin-top: -8px;
          padding-top: 0;
        }
      </style>
      <slot></slot>
    `;
  }

  attributeChangedCallback(_name: string, _old: unknown, title: string | null) {
    this.#root.querySelector(".card-header")?.remove();
    if (title) {
      const header = document.createElement("h1");
      header.className = "card-header";
      header.textContent = title;
      this.#root.querySelector("slot")?.before(header);
    }
  }
}

async function loadFont(name: string, weight: string): Promise<void> {
  const { href } = new URL(`${FONT_FOLDER}/${name}.woff2`, import.meta.url);
  const font = new FontFace("Roboto", `url(${href})`, { weight });
  document.fonts.add(await font.load());
}

/** Home Assistant changes the theme in the same way, without a new card. */
export function applyTheme(name: ThemeName): void {
  for (const [variable, value] of Object.entries(THEMES[name])) {
    document.documentElement.style.setProperty(variable, value);
  }
}

/** Prepares an empty dashboard for each test of a file. */
export function useDashboard(): void {
  beforeAll(async () => {
    customElements.define("ha-card", HaCard);
    await Promise.all([
      loadFont("Roboto-Regular", "400"),
      loadFont("Roboto-Medium", "500"),
    ]);
    document.body.style.fontFamily = "Roboto";
    document.body.style.background = "var(--primary-background-color)";
  });

  beforeEach(() => {
    // The tests give the weather to the card, so it must not load any.
    PrecipitationCard.feeds = null;
    // Only the date: Vitest needs the real timers to talk to the browser.
    vi.useFakeTimers({ toFake: ["Date"], now: SAMPLE_NOW });
    applyTheme("light");
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });
}

/** Moves the mouse away after each test, so that it never points at a card. */
export function useMouse(): void {
  afterEach(async () => {
    await userEvent.unhover(document.body);
  });
}

export interface CardSetup {
  /** The width of the card, in pixels. */
  readonly width: number;
  readonly unit?: "in" | "mm";
  readonly options?: Readonly<Record<string, unknown>>;
  readonly readings?: Readings;
  readonly direction?: "ltr" | "rtl";
}

export async function placeCard({
  width,
  unit = "in",
  options = {},
  readings = SAMPLE_READINGS,
  direction = "ltr",
}: CardSetup): Promise<PrecipitationCard> {
  const card = new PrecipitationCard();
  card.setConfig({ type: `custom:${CARD_TAG}`, ...options });
  card.hass = {
    config: {
      latitude: 46.53,
      longitude: -87.55,
      location_name: "Home",
      time_zone: "America/Detroit",
      unit_system: { accumulated_precipitation: unit },
    },
    locale: {
      language: "en",
      number_format: "language",
      time_format: "language",
      time_zone: "local",
    },
  };
  card.weather = createWeather(readings);

  const column = document.createElement("div");
  column.dir = direction;
  column.style.width = `${String(width)}px`;
  column.append(card);
  document.body.append(column);
  await card.updateComplete;
  return card;
}

export function findAll(
  card: PrecipitationCard,
  selector: string,
): HTMLElement[] {
  return [...(card.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? [])];
}

export function findOne(
  card: PrecipitationCard,
  selector: string,
): HTMLElement {
  const [element] = findAll(card, selector);
  if (!element) {
    throw new Error(`The card has no ${selector}.`);
  }
  return element;
}

/** Reads the texts that someone who looks at the card can see. */
export function visibleTexts(
  card: PrecipitationCard,
  selector: string,
): string[] {
  return findAll(card, selector)
    .filter((element) => element.checkVisibility({ visibilityProperty: true }))
    .map((element) => element.textContent.trim())
    .filter((text) => text !== "");
}

/** Waits until the card describes a day below its chart. */
export async function expectDay(
  card: PrecipitationCard,
  title: string,
): Promise<void> {
  await expect
    .poll(() => findOne(card, ".readout .title").textContent)
    .toBe(title);
}
