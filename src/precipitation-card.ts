/**
 * The card element that Home Assistant places on a dashboard. It shows a note
 * instead of the chart while it has no weather data.
 */
import {
  LitElement,
  type PropertyValues,
  type TemplateResult,
  css,
  html,
  nothing,
} from "lit";

import { type CalendarDate, localDate } from "./calendar";
import { createConfigForm, createStubConfig } from "./card-editor";
import { type CardView, createCardView } from "./card-view";
import type { PanelKind } from "./chart-model";
import { chartStyles, renderChart } from "./chart-template";
import { type CardOptions, parseConfig } from "./config";
import { TEXT } from "./constants";
import type {
  CardConfig,
  ConfigForm,
  GridOptions,
  HomeAssistant,
} from "./home-assistant";
import type { Readings } from "./precipitation";
import type { WateringSummary } from "./watering-summary";

/** The heights in a masonry view, in rows of about 50 pixels. */
const ROWS_OF_DETAILS = 2;
const ROWS_OF_SNOW = 3;
const ROWS_OF_RAIN = 3;
const ROWS_OF_WATERING = 2;

/**
 * Tells whether a setting that the card uses changed. Home Assistant sets a new
 * object for each change in the home, and almost none of them concern this card.
 */
function hasNewSettings(
  value: HomeAssistant | undefined,
  old: HomeAssistant | undefined,
): boolean {
  return (
    value?.config.unit_system.accumulated_precipitation !==
      old?.config.unit_system.accumulated_precipitation ||
    value?.locale.language !== old?.locale.language ||
    value?.locale.number_format !== old?.locale.number_format
  );
}

export class PrecipitationCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    readings: { attribute: false },
    options: { state: true },
    selectedDate: { state: true },
  };

  static override styles = [
    chartStyles,
    css`
      .content {
        padding: 16px;
      }

      .readout,
      .watering {
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px solid var(--divider-color);
        font-size: 14px;
        line-height: 20px;
      }

      .title,
      .verdict {
        font-weight: 500;
      }

      .name {
        display: inline-block;
        min-width: 40px;
        color: var(--secondary-text-color);
      }

      .mark {
        display: inline-block;
        width: 10px;
        height: 10px;
        margin-inline-end: 6px;
        border-radius: 2px;
        background: var(--series-color);
      }

      .readout .snow {
        --series-color: var(--teal-color, #009688);
      }

      .readout .rain {
        --series-color: var(--blue-color, #2196f3);
      }

      .watering-title {
        font-size: 12px;
        color: var(--secondary-text-color);
      }

      .facts {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 24px;
        margin: 8px 0 0;
      }

      .fact dt {
        font-size: 12px;
        line-height: 16px;
        color: var(--secondary-text-color);
      }

      .fact dd {
        margin: 0;
      }
    `,
  ];

  /** Home Assistant creates the card's editor from this. */
  static getConfigForm(): ConfigForm {
    return createConfigForm();
  }

  /** Home Assistant adds these options to a new card. */
  static getStubConfig(): Readonly<Record<string, unknown>> {
    return createStubConfig();
  }

  /** Home Assistant sets this, and sets it again after each change. */
  declare hass: HomeAssistant | undefined;

  /** The weather data. */
  declare readings: Readings | undefined;

  declare protected options: CardOptions | undefined;

  /** The day that the user chose, or `null` to describe today. */
  declare protected selectedDate: CalendarDate | null;

  #view: CardView | null = null;

  constructor() {
    super();
    this.selectedDate = null;
  }

  /**
   * Accepts the configuration from the dashboard.
   *
   * Home Assistant shows the message of an error thrown here on the card.
   */
  setConfig(config: CardConfig): void {
    this.options = parseConfig(config);
  }

  getCardSize(): number {
    const {
      showSnow = true,
      showRain = true,
      showWatering = true,
    } = this.options ?? {};
    const snowRows = showSnow ? ROWS_OF_SNOW : 0;
    const rainRows = showRain ? ROWS_OF_RAIN : 0;
    const wateringRows = showWatering ? ROWS_OF_WATERING : 0;
    return ROWS_OF_DETAILS + snowRows + rainRows + wateringRows;
  }

  getGridOptions(): GridOptions {
    return { columns: 12, min_columns: 6 };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("pointerup", this.#forgetDayAfterTap, true);
  }

  override disconnectedCallback(): void {
    window.removeEventListener("pointerup", this.#forgetDayAfterTap, true);
    super.disconnectedCallback();
  }

  override shouldUpdate(changed: PropertyValues): boolean {
    const isOnlyHass = changed.size === 1 && changed.has("hass");
    if (!isOnlyHass) {
      return true;
    }
    const old = changed.get("hass") as HomeAssistant | undefined;
    return hasNewSettings(this.hass, old) || this.#isNewDay();
  }

  override willUpdate(changed: PropertyValues): void {
    const hasNewContent = ["hass", "readings", "options"].some((name) =>
      changed.has(name),
    );
    if (hasNewContent) {
      this.#view = this.#createView();
    }
    this.#forgetHiddenDay();
  }

  override render(): TemplateResult {
    return html`
      <ha-card>
        <div class="content">
          ${this.#view ? this.#renderView(this.#view) : TEXT.notReady}
        </div>
      </ha-card>
    `;
  }

  /** The view names today, so it is out of date after midnight. */
  #isNewDay(): boolean {
    if (!this.#view || !this.readings) {
      return false;
    }
    const today = localDate(new Date(), this.readings.timeZone);
    return today !== this.#view.today;
  }

  #createView(): CardView | null {
    const { hass, readings, options } = this;
    if (!hass || !readings || !options) {
      return null;
    }
    const today = localDate(new Date(), readings.timeZone);
    return createCardView(readings, options, hass, today);
  }

  readonly #selectDay = (date: CalendarDate | null): void => {
    this.selectedDate = date;
  };

  /** Otherwise, the card would choose the day again when it is back. */
  #forgetHiddenDay(): void {
    const days = this.#view?.days;
    if (days?.every(({ date }) => date !== this.selectedDate)) {
      this.selectedDate = null;
    }
  }

  /** The chart notices when a mouse leaves it, but not a tap elsewhere. */
  readonly #forgetDayAfterTap = (event: PointerEvent): void => {
    const days = this.renderRoot.querySelector(".days");
    const isInChart = days !== null && event.composedPath().includes(days);
    if (event.pointerType !== "mouse" && !isInChart) {
      this.selectedDate = null;
    }
  };

  #renderView(view: CardView): TemplateResult {
    const selected = this.selectedDate ?? view.today;
    return html`
      ${renderChart(view, selected, this.#selectDay)}
      ${this.#renderReadout(view, selected)}
      ${view.watering ? this.#renderWatering(view.watering) : nothing}
    `;
  }

  #renderReadout(view: CardView, selected: CalendarDate) {
    const day = view.days.find(({ date }) => date === selected);
    if (!day) {
      return nothing;
    }
    const { description } = day;
    const renderAmount = (kind: PanelKind) => html`
      <div class=${kind}>
        <span class="mark"></span><span class="name">${TEXT[kind]}</span>
        ${description[kind]}
      </div>
    `;
    return html`
      <div class="readout">
        <div class="title">${description.title}</div>
        ${view.panels.map(({ kind }) => renderAmount(kind))}
      </div>
    `;
  }

  #renderWatering({ verdict, facts }: WateringSummary): TemplateResult {
    return html`
      <div class="watering">
        <div class="watering-title">${TEXT.waterTitle}</div>
        <div class="verdict">${verdict}</div>
        <dl class="facts">
          ${facts.map(
            ({ name, value }) => html`
              <div class="fact">
                <dt>${name}</dt>
                <dd>${value}</dd>
              </div>
            `,
          )}
        </dl>
      </div>
    `;
  }
}
