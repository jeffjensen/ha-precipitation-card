/**
 * Draws the chart: one column for each day, with a panel for the rain and one
 * for the snow, the date, and the temperatures. Each column is a button, so that
 * a mouse, a finger, and the keyboard can all choose a day.
 */
import { type TemplateResult, css, html, nothing } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";

import type { CalendarDate } from "./calendar";
import type { CardView, DayColumn } from "./card-view";
import type { Bar, Panel, PanelKind } from "./chart-model";
import { TEXT } from "./constants";

/** Receives the day that the user chose, or `null` for none. */
export type SelectDay = (date: CalendarDate | null) => void;

export const chartStyles = css`
  .chart {
    --rain-color: var(--blue-color, #2196f3);
    --snow-color: var(--teal-color, #009688);
    --title-height: 32px;
    --panel-gap: 10px;
    --plot-height: 72px;
    container: chart / inline-size;
    display: flex;
    font-size: 11px;
    line-height: 14px;
    color: var(--secondary-text-color);
  }

  .snow {
    --series-color: var(--snow-color);
  }

  .rain {
    --series-color: var(--rain-color);
  }

  .axis {
    display: flex;
    flex: none;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .panel-title {
    /* The title may be wider than the numbers below it. */
    width: 0;
    height: var(--title-height);
    white-space: nowrap;
    font-size: 12px;
    font-weight: 500;
    color: var(--primary-text-color);
  }

  .equivalent-title {
    margin-inline-start: 6px;
    font-size: 11px;
    font-weight: 400;
    color: var(--secondary-text-color);
  }

  /* Keeps the title away from the panel above it. */
  .panel-title:not(:first-child),
  .plot:not(:first-child) {
    margin-top: var(--panel-gap);
  }

  .axis-labels {
    display: flex;
    flex-direction: column-reverse;
    justify-content: space-between;
    height: var(--plot-height);
    padding-inline-end: 6px;
  }

  /* Without a height, each label is centered on its line. */
  .axis-labels span {
    height: 0;
    line-height: 0;
  }

  .days {
    display: flex;
    flex: 1;
    min-width: 0;
  }

  .day {
    all: unset;
    box-sizing: border-box;
    container-type: inline-size;
    flex: 1;
    min-width: 0;
    border-radius: 6px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .day.selected {
    background: var(--divider-color);
  }

  .day:focus-visible {
    outline: 2px solid var(--primary-color);
  }

  .plot {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    height: var(--plot-height);
    padding-top: var(--title-height);
    /* One line for each step of the axis, down from the largest value. */
    background: linear-gradient(var(--divider-color) 1px, transparent 1px) 0 0 /
      100% calc(100% / var(--steps)) content-box;
    border-bottom: 1px solid var(--secondary-text-color);
  }

  .bar {
    flex: none;
    box-sizing: border-box;
    width: 70%;
    max-width: 24px;
    min-height: 2px;
    background: var(--series-color);
  }

  .bar:first-of-type {
    border-radius: 4px 4px 0 0;
  }

  .bar.expected {
    opacity: 0.5;
  }

  /* An opaque tint hides the lines behind the bar, but needs a new browser. */
  @supports (color: color-mix(in srgb, red, red)) {
    .bar.expected {
      opacity: 1;
      background: color-mix(
        in srgb,
        var(--series-color) 50%,
        var(--card-background-color, #ffffff)
      );
    }
  }

  /* The gap separates the forecast from what fell. */
  .bar.expected + .bar.observed {
    margin-top: 2px;
  }

  .value {
    display: none;
    line-height: 13px;
    font-size: 10px;
    white-space: nowrap;
    color: var(--primary-text-color);
    /* Keeps a line of the axis from striking the number through. */
    text-shadow:
      0 0 2px var(--card-background-color, #ffffff),
      0 0 2px var(--card-background-color, #ffffff),
      0 0 2px var(--card-background-color, #ffffff),
      0 0 2px var(--card-background-color, #ffffff);
  }

  .value.largest,
  .value.unknown {
    display: block;
  }

  /* The row below the bars, which the axis column leaves empty. */
  .equivalent {
    display: flex;
    justify-content: center;
    height: 14px;
    font-size: 10px;
    white-space: nowrap;
  }

  .equivalent span {
    display: none;
  }

  .equivalent .largest {
    display: block;
  }

  /* A very narrow card has no room for the title that explains the row. */
  @container chart (max-width: 210px) {
    .equivalent,
    .equivalent-title {
      display: none;
    }
  }

  .day-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 4px 0;
  }

  .day.today .day-of-month {
    min-width: 18px;
    border-radius: 7px;
    text-align: center;
    font-weight: 500;
    color: var(--text-primary-color, #ffffff);
    background: var(--primary-color);
  }

  .temperature {
    font-size: 10px;
    white-space: nowrap;
  }

  /* The rows are at the bottom of the chart, and the dates have no title. */
  .temperature-titles {
    display: flex;
    flex-direction: column;
    margin-top: auto;
    padding-bottom: 4px;
    padding-inline-end: 6px;
  }

  /* A column shows a value, or its date, only where there is room. */
  @container (min-width: 21px) {
    .value:not(.wide),
    .equivalent span:not(.wide) {
      display: block;
    }

    /* All numbers of this row are at the same height, so a wide one overlaps. */
    .equivalent .wide {
      display: none;
    }
  }

  @container (min-width: 27px) {
    .value.wide,
    .equivalent .wide {
      display: block;
    }
  }

  /* Three characters, such as those of 104 or -12, need more room than a date. */
  @container (max-width: 18px) {
    .day-label.minor .temperature.wide {
      visibility: hidden;
    }
  }

  @container (max-width: 14px) {
    .day:not(.today) .day-label.minor {
      visibility: hidden;
    }
  }

  /* In the first column, they would reach the title of the row. */
  @container (max-width: 6px) {
    .day:first-child .temperature.wide,
    .day-label:not(.major) .temperature.wide {
      visibility: hidden;
    }
  }

  @container (max-width: 4.5px) {
    .day:not(.today) .day-label:not(.major) {
      visibility: hidden;
    }

    .value.unknown:not(.largest) {
      display: none;
    }
  }

  .keys {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin-top: 4px;
    font-size: 12px;
    color: var(--secondary-text-color);
  }

  .swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-inline-end: 6px;
    border-radius: 2px;
    background: var(--secondary-text-color);
  }

  .swatch.expected {
    opacity: 0.5;
  }
`;

/** On a narrow card, only every third date has room, counted from today. */
const DATE_STEP = 3;

/** With many days on a narrow card, only every ninth date has room. */
const WIDE_DATE_STEP = 9;

/** A longer label, such as `~14.4`, needs a wider column. */
const SHORT_LABEL_LENGTH = 4;

/** A temperature with more characters is wider than the date above it. */
const SHORT_TEMPERATURE_LENGTH = 2;

/** Hebrew, Arabic, and Persian put an invisible mark before a minus sign. */
const DIRECTION_MARKS = /[\u061c\u200e\u200f]/g;

function isWide(label: string): boolean {
  return label.length > SHORT_LABEL_LENGTH;
}

function renderBar(bar: Bar): TemplateResult {
  const { observedPercent, expectedPercent, label } = bar;
  const valueClasses = classMap({
    value: true,
    largest: bar.isLargest,
    unknown: bar.isUnknown,
    wide: isWide(label),
  });
  const renderPart = (name: string, percent: number) =>
    percent === 0
      ? nothing
      : html`<div
          class="bar ${name}"
          style=${styleMap({ height: `${String(percent)}%` })}
        ></div>`;
  return html`
    ${label === "" ? nothing : html`<span class=${valueClasses}>${label}</span>`}
    ${renderPart("expected", expectedPercent)}
    ${renderPart("observed", observedPercent)}
  `;
}

/** Draws the number below a bar, or the empty place of a missing one. */
function renderEquivalent({ equivalentLabel, isLargest }: Bar): TemplateResult {
  const classes = classMap({
    largest: isLargest,
    wide: isWide(equivalentLabel),
  });
  return html`<div class="equivalent">
    <span class=${classes}>${equivalentLabel}</span>
  </div>`;
}

function renderTemperature(label: string): TemplateResult {
  const visibleText = label.replace(DIRECTION_MARKS, "");
  const classes = classMap({
    temperature: true,
    wide: visibleText.length > SHORT_TEMPERATURE_LENGTH,
  });
  // Without its own direction, a right-to-left page shows -13 as 13-.
  return html`<span class=${classes}><bdi>${label}</bdi></span>`;
}

function describeDay(day: DayColumn, kinds: readonly PanelKind[]): string {
  const { description, temperature } = day;
  const { title, equivalents } = description;
  const amounts = kinds.flatMap((kind) => {
    const amount = TEXT.amountLabel(TEXT[kind], description[kind]);
    const equivalent = equivalents[kind];
    return equivalent === null ? [amount] : [amount, equivalent];
  });
  if (temperature === null) {
    return TEXT.dayLabel(title, amounts);
  }
  const name = TEXT.temperatureForScreenReaders;
  const highAndLow = TEXT.amountLabel(name, temperature.description);
  return TEXT.dayLabel(title, [...amounts, highAndLow]);
}

/**
 * Tells a finger from a mouse. The chart needs pointer events for this: after a
 * tap, the browser also sends mouse events, for the finger and then for a mouse
 * that rests somewhere else.
 */
function isFinger({ pointerType }: PointerEvent): boolean {
  return pointerType === "touch";
}

/** Finds the column that a key moves to. */
function findTarget(key: string, column: Element): Element | null | undefined {
  switch (key) {
    case "ArrowLeft":
      return column.previousElementSibling;
    case "ArrowRight":
      return column.nextElementSibling;
    case "Home":
      return column.parentElement?.firstElementChild;
    case "End":
      return column.parentElement?.lastElementChild;
    default:
      return null;
  }
}

/** Swaps the arrow keys where the days run from right to left. */
function toReadingOrder(key: string, column: Element): string {
  if (getComputedStyle(column).direction !== "rtl") {
    return key;
  }
  switch (key) {
    case "ArrowLeft":
      return "ArrowRight";
    case "ArrowRight":
      return "ArrowLeft";
    default:
      return key;
  }
}

function moveFocus(event: KeyboardEvent): void {
  // With one of these keys, it is a shortcut of the browser, such as Alt+Left.
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  const column = event.currentTarget as HTMLElement;
  const target = findTarget(toReadingOrder(event.key, column), column);
  if (target instanceof HTMLElement) {
    // The page would scroll otherwise.
    event.preventDefault();
    target.focus();
  }
}

function renderAxis(panel: Panel): TemplateResult {
  const { title, equivalentTitle, axisLabels, kind } = panel;
  return html`
    <div class="panel-title ${kind}">
      <span>${title}</span>${
        equivalentTitle === null
          ? nothing
          : html`<span class="equivalent-title">${equivalentTitle}</span>`
      }
    </div>
    <div class="axis-labels">
      ${axisLabels.map((label) => html`<span>${label}</span>`)}
    </div>
    ${equivalentTitle === null ? nothing : html`<div class="equivalent"></div>`}
  `;
}

function renderTemperatureTitles(titles: readonly string[]): TemplateResult {
  return html`<div class="temperature-titles">
    ${titles.map((title) => html`<span class="temperature">${title}</span>`)}
  </div>`;
}

function renderKeys(panels: readonly Panel[]): TemplateResult {
  const hasEstimates = panels.some((panel) => panel.hasEstimates);
  return html`
    <div class="keys">
      <span class="key"><span class="swatch"></span>${TEXT.keyFell}</span>
      <span class="key"
        ><span class="swatch expected"></span>${TEXT.keyForecast}</span
      >
      ${
        hasEstimates
          ? html`<span class="key">${TEXT.keyEstimated}</span>`
          : nothing
      }
    </div>
  `;
}

/**
 * Draws the chart.
 *
 * @param selected the date of the day that the card describes
 */
export function renderChart(
  { days, panels, temperatureRows }: CardView,
  selected: CalendarDate,
  selectDay: SelectDay,
): TemplateResult {
  const kinds = panels.map(({ kind }) => kind);
  const todayIndex = days.findIndex(({ isToday }) => isToday);

  const renderDay = (day: DayColumn, index: number) => {
    const isSelected = day.date === selected;
    const select = () => {
      selectDay(day.date);
    };
    const selectUnderMouse = (event: PointerEvent) => {
      // A finger also enters a day to scroll the page, and a tap is a click.
      if (!isFinger(event)) {
        select();
      }
    };
    const daysFromToday = index - todayIndex;
    const labelClasses = classMap({
      "day-label": true,
      minor: daysFromToday % DATE_STEP !== 0,
      major: daysFromToday % WIDE_DATE_STEP === 0,
    });
    return html`
      <button
        class=${classMap({ day: true, today: day.isToday, selected: isSelected })}
        tabindex=${isSelected ? 0 : -1}
        aria-label=${describeDay(day, kinds)}
        aria-current=${day.isToday ? "date" : nothing}
        @pointerenter=${selectUnderMouse}
        @focus=${select}
        @click=${select}
        @keydown=${moveFocus}
      >
        ${panels.map(({ kind, bars, axisLabels, equivalentTitle }) => {
          const bar = bars[index];
          const steps = String(axisLabels.length - 1);
          return html`<div
              class="plot ${kind}"
              style=${styleMap({ "--steps": steps })}
            >
              ${bar ? renderBar(bar) : nothing}
            </div>
            ${bar && equivalentTitle !== null ? renderEquivalent(bar) : nothing}`;
        })}
        <div class=${labelClasses}>
          <span>${day.weekday}</span>
          <span class="day-of-month">${day.dayOfMonth}</span>
          ${day.temperature?.labels.map(renderTemperature)}
        </div>
      </button>
    `;
  };

  return html`
    <div class="chart" role="group" aria-label=${TEXT.chart}>
      <div class="axis" aria-hidden="true">
        ${panels.map(renderAxis)}
        ${
          temperatureRows.length === 0
            ? nothing
            : renderTemperatureTitles(temperatureRows)
        }
      </div>
      <div
        class="days"
        @pointerleave=${(event: PointerEvent) => {
          if (!isFinger(event)) {
            selectDay(null);
          }
        }}
      >
        ${days.map(renderDay)}
      </div>
    </div>
    ${renderKeys(panels)}
  `;
}
