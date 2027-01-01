/**
 * The card element that Home Assistant places on a dashboard. It shows a text
 * instead of the chart until it has the weather.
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
import { DEFAULT_TITLE, TEXT } from "./constants";
import { creditsStyles, renderWeatherCredits } from "./credits-template";
import { startOfForecast } from "./daily-totals";
import type {
  CardConfig,
  ConfigForm,
  GridOptions,
  HomeAssistant,
} from "./home-assistant";
import { describePlace } from "./place-name";
import { refreshStyles, renderRefreshButton } from "./refresh-button";
import type { WateringSummary } from "./watering-summary";
import { WeatherController } from "./weather-controller";
import type { WeatherFeeds } from "./weather-feed";
import type { Weather } from "./weather-loader";

/**
 * The heights in a masonry view, in rows of about 50 pixels. The location is
 * less than half a row high, so it does not count.
 */
const ROWS_OF_TITLE = 1;
const ROWS_OF_DETAILS = 2;
const ROWS_OF_CREDITS = 2;
const ROWS_OF_SNOW = 3;
const ROWS_OF_RAIN = 3;
const ROWS_OF_TEMPERATURES = 1;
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
    value?.config.latitude !== old?.config.latitude ||
    value?.config.longitude !== old?.config.longitude ||
    value?.config.location_name !== old?.config.location_name ||
    value?.config.unit_system.accumulated_precipitation !==
      old?.config.unit_system.accumulated_precipitation ||
    value?.locale.language !== old?.locale.language ||
    value?.locale.number_format !== old?.locale.number_format ||
    value?.config.time_zone !== old?.config.time_zone ||
    value?.locale.time_format !== old?.locale.time_format ||
    value?.locale.time_zone !== old?.locale.time_zone
  );
}

export class PrecipitationCard extends LitElement {
  /**
   * Where the cards get their weather. The entry point of the bundle sets it.
   * Without it, a card asks no service.
   */
  static feeds: WeatherFeeds | null = null;

  static override properties = {
    hass: { attribute: false },
    weather: { attribute: false },
    isLoading: { state: true },
    loadFailure: { state: true },
    options: { state: true },
    selectedDate: { state: true },
  };

  static override styles = [
    chartStyles,
    creditsStyles,
    refreshStyles,
    css`
      .place {
        margin-bottom: 12px;
        font-size: 14px;
        line-height: 20px;
        color: var(--secondary-text-color);
      }

      /*
       * Home Assistant leaves 24 pixels below a title, and this line needs only 4.
       * The margin includes that of the card-content, because the two collapse.
       */
      .place.below-title {
        margin-top: -20px;
      }

      .readouts,
      .watering {
        font-size: 14px;
        line-height: 20px;
      }

      /* Without a chart, the summary follows the title, and needs no line. */
      .readouts,
      .readouts + .watering {
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px solid var(--divider-color);
      }

      /* All texts of a kind are in the same place, and the highest one decides. */
      .readouts,
      .verdicts {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
      }

      .readouts > *,
      .verdicts > * {
        grid-area: 1 / 1;
      }

      .room {
        visibility: hidden;
      }

      .title,
      .verdicts {
        font-weight: 500;
      }

      .name {
        flex: none;
        min-width: 40px;
        margin-inline-end: 4px;
        color: var(--secondary-text-color);
      }

      /* The temperatures have no color, so their mark is only an empty place. */
      .mark {
        flex: none;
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

      .line {
        display: flex;
        align-items: baseline;
      }

      /* A second line starts below the amount, not below the mark. */
      .amounts {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 10px;
      }

      /*
       * The browser puts both sizes of text on one baseline. With the line height
       * of the amount, the small text would make the line higher on Linux. On a
       * line of its own, it is as high as the amount, together with the gap.
       */
      .as-other {
        font-size: 12px;
        line-height: 16px;
        color: var(--secondary-text-color);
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

  /** The weather of the place, or `null` before the first answer. */
  declare weather: Weather | null;

  /** Whether newer weather is on its way. */
  declare protected isLoading: boolean;

  /** Why the card could not load newer weather, or `null`. */
  declare protected loadFailure: string | null;

  declare protected options: CardOptions | undefined;

  /** The day that the user chose, or `null` to describe today. */
  declare protected selectedDate: CalendarDate | null;

  #view: CardView | null = null;
  /**
   * The same weather with the texts of the other state: as if the card loaded
   * newer weather, or as if it did not. The card keeps room for both. Otherwise,
   * the button would move away from the finger that pressed it.
   */
  #otherView: CardView | null = null;

  readonly #controller = new WeatherController(this, (feed) => {
    this.weather = feed.weather;
    this.isLoading = feed.isLoading;
    this.loadFailure = feed.failure;
  });

  constructor() {
    super();
    this.weather = null;
    this.isLoading = false;
    this.loadFailure = null;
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
      title = DEFAULT_TITLE,
      showSnow = true,
      showRain = true,
      showTemperatures = true,
      showWatering = true,
    } = this.options ?? {};
    const titleRows = title === null ? 0 : ROWS_OF_TITLE;
    const snowRows = showSnow ? ROWS_OF_SNOW : 0;
    const rainRows = showRain ? ROWS_OF_RAIN : 0;
    const showsChart = showSnow || showRain;
    const detailRows = showsChart ? ROWS_OF_DETAILS : 0;
    const showsTemperatures = showsChart && showTemperatures;
    const temperatureRows = showsTemperatures ? ROWS_OF_TEMPERATURES : 0;
    const wateringRows = showWatering ? ROWS_OF_WATERING : 0;
    const chartRows = snowRows + rainRows + temperatureRows + detailRows;
    return titleRows + chartRows + wateringRows + ROWS_OF_CREDITS;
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
    return hasNewSettings(this.hass, old) || this.#isViewOutdated();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has("hass") || changed.has("options")) {
      this.#followPlace();
    }
    const content = ["hass", "weather", "isLoading", "options"];
    const hasNewContent = content.some((name) => changed.has(name));
    if (hasNewContent || this.#isViewOutdated()) {
      this.#view = this.#createView(this.isLoading);
      this.#otherView = this.#createView(!this.isLoading);
    }
    this.#forgetHiddenDay();
  }

  /** Home Assistant places the title and the `card-content` on each card. */
  override render(): TemplateResult {
    return html`
      <ha-card header=${this.options?.title ?? nothing}>
        <div class="card-content">
          ${this.#renderPlace()}
          ${this.#view ? this.#renderView(this.#view) : this.#writeStatus()}
          ${this.#renderCredits()}
        </div>
      </ha-card>
    `;
  }

  /**
   * The name of the town arrives with the weather. Until then, the card names
   * no place, so that the name does not change while the user reads it.
   */
  #renderPlace() {
    const { hass, options, weather, loadFailure } = this;
    const hasNoAnswer = weather === null && loadFailure === null;
    if (!hass || !options?.showLocation || hasNoAnswer) {
      return nothing;
    }
    const place = describePlace(weather?.town ?? null, options.location, hass);
    const position = options.title === null ? "" : "below-title";
    // Without its own direction, a right-to-left page mixes up coordinates.
    return html`<div class="place ${position}"><bdi>${place}</bdi></div>`;
  }

  #writeStatus(): string {
    const { loadFailure, options } = this;
    if (loadFailure === null || !options) {
      return TEXT.loading;
    }
    const isOffline = loadFailure === TEXT.loadFailure.offline;
    const retry = isOffline
      ? TEXT.retryWhenOnline
      : TEXT.retryEvery(options.intervals.retryMinutes);
    return TEXT.notLoaded(loadFailure, retry);
  }

  #renderRefreshButton(): TemplateResult {
    return renderRefreshButton(this.isLoading, this.#refresh);
  }

  readonly #refresh = (): void => {
    this.#controller.refreshNow();
  };

  #renderCredits() {
    const { hass, weather, loadFailure } = this;
    const hasNoAnswer = weather === null && loadFailure === null;
    if (!hass || hasNoAnswer) {
      return nothing;
    }
    const button = this.#renderRefreshButton();
    const shown = weather && this.#withoutUnusedFailure(weather);
    return renderWeatherCredits(shown, loadFailure, hass, button);
  }

  /**
   * A report of snow changes only how the water divides into rain and snow. So
   * without a chart, no amount is less exact when ACIS did not answer.
   */
  #withoutUnusedFailure(weather: Weather): Weather {
    if (this.options?.showSnow || this.options?.showRain) {
      return weather;
    }
    const failedSources = weather.failedSources.filter((id) => id !== "acis");
    return { ...weather, failedSources };
  }

  #followPlace(): void {
    const { hass, options } = this;
    const { feeds } = PrecipitationCard;
    if (hass && options && feeds) {
      const place = options.location ?? hass.config;
      const feed = feeds.feedFor(place, options.sources);
      this.#controller.follow(feed, options.intervals);
    }
  }

  /** The view names today, and tells which hours are over. */
  #isViewOutdated(): boolean {
    if (!this.#view || !this.weather || !this.options) {
      return false;
    }
    const { readings } = this.weather;
    const { refreshHours } = this.options.intervals;
    const now = new Date();
    const forecastFrom = startOfForecast(readings, now, refreshHours);
    return (
      localDate(now, readings.timeZone) !== this.#view.today ||
      forecastFrom.getTime() !== this.#view.forecastFrom.getTime()
    );
  }

  #createView(isLoading: boolean): CardView | null {
    const { hass, weather, options } = this;
    if (!hass || !weather || !options) {
      return null;
    }
    const { readings } = weather;
    return createCardView(readings, options, hass, new Date(), isLoading);
  }

  readonly #selectDay = (date: CalendarDate | null): void => {
    this.selectedDate = date;
  };

  /** Otherwise, the card would choose the day again when it is back. */
  #forgetHiddenDay(): void {
    if (!this.#view) {
      return;
    }
    const { days, panels } = this.#view;
    const isShown = days.some(({ date }) => date === this.selectedDate);
    if (panels.length === 0 || !isShown) {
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
    return html`
      ${view.panels.length > 0 ? this.#renderDays(view) : nothing}
      ${view.watering ? this.#renderWatering(view.watering) : nothing}
    `;
  }

  /** Draws the chart, and describes a day below it. */
  #renderDays(view: CardView): TemplateResult {
    const selected = this.selectedDate ?? view.today;
    return html`
      ${renderChart(view, selected, this.#selectDay)}
      <div class="readouts">
        <div class="readout">${this.#renderReadout(view, selected)}</div>
        ${[view, ...this.#viewsWithOtherTexts(view)].map((state) =>
          state.days.map(
            ({ date }) => html`
              <div class="room" aria-hidden="true">
                ${this.#renderReadout(state, date)}
              </div>
            `,
          ),
        )}
      </div>
    `;
  }

  /**
   * Describes a day. The card also describes every day out of sight: without the
   * room for the longest text, the height of the card would change while the
   * mouse moves over the days.
   */
  #renderReadout(view: CardView, date: CalendarDate) {
    const day = view.days.find((candidate) => candidate.date === date);
    if (!day) {
      return nothing;
    }
    const { description, temperature } = day;
    const renderAmount = (kind: PanelKind) => {
      const equivalent = description.equivalents[kind];
      return html`
        <div class="line ${kind}">
          <span class="mark"></span>
          <span class="name">${TEXT[kind]}</span>
          <div class="amounts">
            <span>${description[kind]}</span>
            ${
              equivalent === null
                ? nothing
                : html`<span class="as-other">${equivalent}</span>`
            }
          </div>
        </div>
      `;
    };
    return html`
      <div class="title">${description.title}</div>
      ${view.panels.map(({ kind }) => renderAmount(kind))}
      ${
        temperature === null
          ? nothing
          : html`
              <div class="line high-and-low">
                <span class="mark"></span>
                <span class="name">${TEXT.temperature}</span>
                <span>${temperature.description}</span>
              </div>
            `
      }
    `;
  }

  /** Without a gap, loading changes no text, so one room is enough. */
  #viewsWithOtherTexts(view: CardView): CardView[] {
    const other = this.#otherView;
    const isEqual = view.days.every(({ description }, index) => {
      const otherDescription = other?.days[index]?.description;
      return (
        description.snow === otherDescription?.snow &&
        description.rain === otherDescription.rain
      );
    });
    return other && !isEqual ? [other] : [];
  }

  #renderWatering({ verdict, facts }: WateringSummary): TemplateResult {
    const otherVerdict = this.#otherView?.watering?.verdict;
    return html`
      <div class="watering">
        <div class="watering-title">${TEXT.waterTitle}</div>
        <div class="verdicts">
          <div class="verdict">${verdict}</div>
          ${
            otherVerdict === verdict
              ? nothing
              : html`<div class="room" aria-hidden="true">${otherVerdict}</div>`
          }
        </div>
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
