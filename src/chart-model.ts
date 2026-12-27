/**
 * Decides what the chart draws: the axis, and the size and label of each bar.
 * Snow and rain each have a panel with its own axis, because snow is about ten
 * times as deep as its water, and would make the rain too small to see.
 */
import { createAxisScale } from "./axis-scale";
import { TEXT } from "./constants";
import { rainAsSnowCm, snowAsRainMm } from "./equivalents";
import type { Amounts, DayPrecipitation } from "./precipitation";
import type { AmountFormat } from "./units";

export type PanelKind = "snow" | "rain";

/** One day in one panel. The forecast is on top of what fell. */
export interface Bar {
  /** The heights, in percent of the panel. */
  readonly observedPercent: number;
  readonly expectedPercent: number;
  /**
   * The total, `?` when a part of it is unknown, `…` when that part is on its
   * way, or empty on a dry day.
   */
  readonly label: string;
  /** The total as the other kind, or empty when there is none to show. */
  readonly equivalentLabel: string;
  readonly isUnknown: boolean;
  readonly isLargest: boolean;
}

export interface Panel {
  readonly kind: PanelKind;
  readonly title: string;
  /** Names the numbers below the bars, or `null` when there are none. */
  readonly equivalentTitle: string | null;
  /** The labels of the axis, from 0 up. */
  readonly axisLabels: readonly string[];
  readonly bars: readonly Bar[];
  readonly hasEstimates: boolean;
}

/** The amounts of one day for one panel, as the weather data has them. */
interface DayAmount {
  readonly observed: number;
  readonly expected: number;
  readonly isUnknown: boolean;
  readonly hasGap: boolean;
  readonly isEstimated: boolean;
  /** The total as the other kind, or `null` when it is unknown. */
  readonly equivalent: number | null;
}

function amountOf(kind: PanelKind, amounts: Amounts): number | null {
  return kind === "snow" ? amounts.snowCm : amounts.rainMm;
}

function readDay(kind: PanelKind, day: DayPrecipitation): DayAmount {
  const { observed, expected, hasGap } = day;
  const observedAmount = observed ? amountOf(kind, observed) : 0;
  const expectedAmount = expected ? amountOf(kind, expected) : 0;
  const isUnknown =
    hasGap || observedAmount === null || expectedAmount === null;
  // The label of an unknown total has no mark.
  const isEstimate =
    kind === "snow" && observed?.snowIsMeasured === false && !isUnknown;
  return {
    observed: observedAmount ?? 0,
    expected: expectedAmount ?? 0,
    isUnknown,
    hasGap,
    isEstimated: isEstimate && observedAmount !== 0,
    equivalent: kind === "snow" ? snowAsRainMm(day) : rainAsSnowCm(day),
  };
}

function totalOf({ observed, expected }: DayAmount): number {
  return observed + expected;
}

function labelOf(
  day: DayAmount,
  format: AmountFormat,
  isLoading: boolean,
): string {
  if (day.isUnknown) {
    const isOnItsWay = isLoading && day.hasGap;
    return isOnItsWay ? TEXT.loadingLabel : TEXT.unknownLabel;
  }
  const total = totalOf(day);
  if (total === 0) {
    return "";
  }
  const number = format.number(total);
  return day.isEstimated ? `${TEXT.estimatePrefix}${number}` : number;
}

function equivalentLabelOf(
  { equivalent }: DayAmount,
  format: AmountFormat | null,
): string {
  return format && equivalent ? format.number(equivalent) : "";
}

/**
 * Creates the panel of the snow or the rain.
 *
 * @param equivalentFormat writes what each bar would be as the other kind, or
 *   `null` to leave that out
 * @param isLoading whether new weather is on its way, which fills the gaps
 */
export function createPanel(
  kind: PanelKind,
  days: readonly DayPrecipitation[],
  format: AmountFormat,
  equivalentFormat: AmountFormat | null,
  isLoading = false,
): Panel {
  const amounts = days.map((day) => readDay(kind, day));
  const totals = amounts.map(totalOf);
  const largest = Math.max(0, ...totals);
  const largestIndex = largest === 0 ? -1 : totals.indexOf(largest);
  const scale = createAxisScale(format.toDisplay(largest), format.axisMinimum);

  const percentOf = (stored: number) =>
    scale.percentOf(format.toDisplay(stored));
  return {
    kind,
    title: TEXT.panelTitle(TEXT[kind], format.unit),
    equivalentTitle:
      equivalentFormat &&
      TEXT.equivalentTitle(TEXT.asOther[kind], equivalentFormat.unit),
    axisLabels: scale.values.map((value) => format.axisValue(value)),
    bars: amounts.map((amount, index) => ({
      observedPercent: percentOf(amount.observed),
      expectedPercent: percentOf(amount.expected),
      label: labelOf(amount, format, isLoading),
      equivalentLabel: equivalentLabelOf(amount, equivalentFormat),
      isUnknown: amount.isUnknown,
      isLargest: index === largestIndex,
    })),
    hasEstimates: amounts.some(({ isEstimated }) => isEstimated),
  };
}
