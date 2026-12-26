/**
 * The time format that the user chose in their Home Assistant profile: with 12
 * or 24 hours, and in the time zone of the browser or of the server. It follows
 * `useAmPm` in Home Assistant's frontend.
 */
import type { HomeAssistant, ProfileLocale } from "./home-assistant";

function usesAmPm({ language, time_format }: ProfileLocale): boolean {
  if (time_format === "12" || time_format === "24") {
    return time_format === "12";
  }
  // Without a language, it is the format of the user's browser.
  const formatLanguage = time_format === "system" ? undefined : language;
  const format = new Intl.DateTimeFormat(formatLanguage, { hour: "numeric" });
  return format.resolvedOptions().hour12 ?? false;
}

/** Creates the format for a date with its time. */
export function createTimeFormat({
  config,
  locale,
}: HomeAssistant): Intl.DateTimeFormat {
  const isServerTime = locale.time_zone === "server";
  return new Intl.DateTimeFormat(locale.language, {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: usesAmPm(locale) ? "h12" : "h23",
    timeZone: isServerTime ? config.time_zone : undefined,
  });
}
