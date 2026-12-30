/**
 * Invents an answer of Open-Meteo for the airport of Keflavik in Iceland, where
 * the card asks no other service. Its time zone has no daylight saving time, so
 * each day has 24 hours, and begins at midnight in UTC.
 */
export const KEFLAVIK = { latitude: 63.98, longitude: -22.61 };

const TIME_ZONE = "Atlantic/Reykjavik";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** As many days as the card asks for. */
const DAYS_BACK = 30;
const DAYS_AHEAD = 16;

const UNITS = {
  precipitation: "mm",
  snowfall: "cm",
  temperature_2m: "°C",
  wet_bulb_temperature_2m: "°C",
} as const;

type HourlyValues = Readonly<Record<keyof typeof UNITS, number>>;

const DRY: HourlyValues = {
  precipitation: 0,
  snowfall: 0,
  temperature_2m: 8,
  wet_bulb_temperature_2m: 6,
};

const RAIN: HourlyValues = { ...DRY, precipitation: 0.5 };

/** In air as warm as this, only the snowfall tells that it is snow. */
const SNOW: HourlyValues = {
  precipitation: 0.5,
  snowfall: 0.35,
  temperature_2m: 2,
  wet_bulb_temperature_2m: 1,
};

/**
 * The weather of each hour of a day, by the days from today. Yesterday is dry,
 * because its last hour is still a forecast for the card just after midnight.
 */
const WEATHER_OF_DAY = new Map([
  [-3, RAIN],
  [-2, SNOW],
  [2, RAIN],
]);

export function createModelAnswer(now: Date) {
  const today = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const hours = Array.from(
    { length: (DAYS_BACK + DAYS_AHEAD) * 24 },
    (_, index) => {
      const day = Math.floor(index / 24) - DAYS_BACK;
      // The amount is what fell in the hour before the time.
      const end = today - DAYS_BACK * DAY_MS + (index + 1) * HOUR_MS;
      return { time: end / 1000, values: WEATHER_OF_DAY.get(day) ?? DRY };
    },
  );
  const names = Object.keys(UNITS) as (keyof typeof UNITS)[];
  const lists = ["best_match", "ecmwf_ifs"].flatMap((model) =>
    names.map((name) => ({
      key: `${name}_${model}`,
      unit: UNITS[name],
      list: hours.map(({ values }) => values[name]),
    })),
  );
  return {
    ...KEFLAVIK,
    timezone: TIME_ZONE,
    hourly_units: {
      time: "unixtime",
      ...Object.fromEntries(lists.map(({ key, unit }) => [key, unit])),
    },
    hourly: {
      time: hours.map(({ time }) => time),
      ...Object.fromEntries(lists.map(({ key, list }) => [key, list])),
    },
  };
}
