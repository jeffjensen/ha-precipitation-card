/**
 * The number format that the user chose in their Home Assistant profile, as
 * the locale that JavaScript's number format needs. It follows
 * `numberFormatToLocale` in Home Assistant's frontend.
 */
import type { FrontendLocale } from "./home-assistant";

const LOCALES: Readonly<Record<string, readonly string[]>> = {
  comma_decimal: ["en-US", "en"],
  decimal_comma: ["de", "es", "it"],
  space_comma: ["fr", "sv", "cs"],
  quote_decimal: ["de-CH"],
  none: ["en-US"],
};

/** Returns `undefined` for the format of the user's browser. */
export function numberLocale(locale: FrontendLocale): string[] | undefined {
  if (locale.number_format === "system") {
    return undefined;
  }
  const chosen = LOCALES[locale.number_format] ?? [locale.language];
  return [...chosen];
}
