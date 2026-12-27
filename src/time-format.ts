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

function isKnownTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The time zone of the profile, or `undefined` for that of the browser. An old
 * browser can miss the time zone of the server.
 */
function profileTimeZone({ config, locale }: HomeAssistant) {
  const isServer = locale.time_zone === "server";
  return isServer && isKnownTimeZone(config.time_zone)
    ? config.time_zone
    : undefined;
}

/**
 * Writes a full hour, such as `2 PM` or `14:00`. It is in the time zone of the
 * location, because the days of the card are too. When that is another hour for
 * the user, the text names the time zone, such as `2 PM EST`.
 */
export function writeHour(
  hour: Date,
  timeZone: string,
  hass: HomeAssistant,
): string {
  const { locale } = hass;
  const isAmPm = usesAmPm(locale);
  const write = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale.language, {
      hour: "numeric",
      hourCycle: isAmPm ? "h12" : "h23",
      ...options,
    }).format(hour);

  const exact = { minute: "2-digit", timeZone } as const;
  const userTime = write({ ...exact, timeZone: profileTimeZone(hass) });
  const isUserTime = write(exact) === userTime;
  // In some time zones, such as that of India, the hours of UTC begin at 30
  // minutes past.
  const minutes = new Intl.DateTimeFormat("en", {
    minute: "numeric",
    timeZone,
  });
  const isShort = isAmPm && minutes.format(hour) === "0";
  return write({
    ...(isShort ? { timeZone } : exact),
    ...(isUserTime ? {} : { timeZoneName: "short" }),
  });
}

/** Creates the format for a date with its time. */
export function createTimeFormat(hass: HomeAssistant): Intl.DateTimeFormat {
  const { locale } = hass;
  return new Intl.DateTimeFormat(locale.language, {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: usesAmPm(locale) ? "h12" : "h23",
    timeZone: profileTimeZone(hass),
  });
}
