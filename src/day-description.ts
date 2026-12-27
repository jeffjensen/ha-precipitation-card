/**
 * Describes one day in words: the date, the snow, and the rain. The card shows
 * this below the chart, and screen readers read it for each bar.
 */
import type { CalendarDate } from "./calendar";
import type { PanelKind } from "./chart-model";
import { TEXT } from "./constants";
import { rainAsSnowCm, snowAsRainMm } from "./equivalents";
import type { FrontendLocale } from "./home-assistant";
import type { Amounts, DayPrecipitation } from "./precipitation";
import type { AmountFormat } from "./units";

export interface DayDescription {
  readonly title: string;
  readonly snow: string;
  readonly rain: string;
  /**
   * What the whole day would be as the other kind, or `null` when the amount is
   * 0 or unknown, or when the card leaves it out.
   */
  readonly equivalents: Readonly<Record<PanelKind, string | null>>;
}

export class DayDescriber {
  readonly #today: CalendarDate;
  readonly #dates: Intl.DateTimeFormat;
  readonly #snowFormat: AmountFormat;
  readonly #waterFormat: AmountFormat;
  readonly #showsEquivalents: boolean;

  constructor(
    today: CalendarDate,
    locale: FrontendLocale,
    snowFormat: AmountFormat,
    waterFormat: AmountFormat,
    showsEquivalents: boolean,
  ) {
    this.#today = today;
    this.#dates = new Intl.DateTimeFormat(locale.language, {
      weekday: "short",
      month: "short",
      day: "numeric",
      // A date without a time is midnight in UTC.
      timeZone: "UTC",
    });
    this.#snowFormat = snowFormat;
    this.#waterFormat = waterFormat;
    this.#showsEquivalents = showsEquivalents;
  }

  describe(day: DayPrecipitation): DayDescription {
    return {
      title: this.#title(day.date),
      snow: this.#snow(day),
      rain: this.#rain(day),
      equivalents: {
        snow: this.#equivalent("snow", snowAsRainMm(day), this.#waterFormat),
        rain: this.#equivalent("rain", rainAsSnowCm(day), this.#snowFormat),
      },
    };
  }

  #equivalent(
    kind: PanelKind,
    amount: number | null,
    format: AmountFormat,
  ): string | null {
    if (!this.#showsEquivalents || !amount) {
      return null;
    }
    return TEXT.equivalent[kind](format.withUnit(amount));
  }

  #title(date: CalendarDate): string {
    const text = this.#dates.format(new Date(date));
    return date === this.#today ? TEXT.today(text) : text;
  }

  #snow(day: DayPrecipitation): string {
    const write = ({ snowCm }: Amounts) =>
      snowCm === null ? TEXT.unknown : this.#snowFormat.withUnit(snowCm);
    const label = (text: string, amounts: Amounts) => {
      if (amounts.snowIsMeasured) {
        return TEXT.measured(text);
      }
      return amounts.snowCm ? TEXT.estimated(text) : text;
    };
    return joinParts(day, write, label);
  }

  #rain(day: DayPrecipitation): string {
    const write = ({ rainMm }: Amounts) =>
      rainMm === null ? TEXT.unknown : this.#waterFormat.withUnit(rainMm);
    return joinParts(day, write, (text) => text);
  }
}

/**
 * Joins what fell, what is unknown because of a gap, and what the forecast adds.
 *
 * @param write writes an amount
 * @param label adds to the text of what fell how sure it is
 */
function joinParts(
  { observed, expected, hasGap }: DayPrecipitation,
  write: (amounts: Amounts) => string,
  label: (text: string, amounts: Amounts) => string,
): string {
  const isOver = !expected && !hasGap;
  const parts: string[] = [];
  if (observed) {
    const fell = write(observed);
    parts.push(label(isOver ? fell : TEXT.soFar(fell), observed));
    if (hasGap) {
      parts.push(TEXT.thenUnknown);
    }
  } else if (hasGap) {
    parts.push(expected ? TEXT.soFar(TEXT.unknown) : TEXT.unknown);
  }
  if (expected) {
    parts.push(TEXT.forecast(write(expected)));
  }
  return parts.join(", ");
}
