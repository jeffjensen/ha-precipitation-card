/**
 * Every fixed name and text of the card, so each one is defined only once.
 */

/** The element name. Dashboards use it as `custom:ha-precipitation-card`. */
export const CARD_TAG = "ha-precipitation-card";

/** The name that the dashboard's card picker shows. */
export const CARD_NAME = "Precipitation history and forecast";

/** The title of a card for which the user chose none. */
export const DEFAULT_TITLE = "Precipitation";

/** The description that the dashboard's card picker shows. */
export const CARD_DESCRIPTION =
  "Snow and rain for each of the past days, and the forecast for each.";

/** The page that the card picker links to for help. */
export const DOCUMENTATION_URL =
  "https://github.com/jeffjensen/ha-precipitation-card";

/** The names of the card's options in the dashboard configuration. */
export const OPTION = {
  title: "title",
  showTitle: "show_title",
  showLocation: "show_location",
  location: "location",
  daysBack: "days_back",
  daysAhead: "days_ahead",
  showSnow: "show_snow",
  showRain: "show_rain",
  topChart: "top_chart",
  showEquivalents: "show_equivalents",
  showTemperatures: "show_temperatures",
  showWatering: "show_watering",
  units: "units",
  weeklyTarget: "weekly_target",
  weeklyTargetUnit: "weekly_target_unit",
  forecastSource: "forecast_source",
  pastSource: "past_source",
  snowSource: "snow_source",
  coldestRain: "coldest_rain",
  coldestRainUnit: "coldest_rain_unit",
  refreshHours: "refresh_hours",
  retryMinutes: "retry_minutes",
} as const;

/** The names and the addresses of the weather services, for the credits. */
export const SERVICES = {
  openMeteo: { name: "Open-Meteo.com", url: "https://open-meteo.com/" },
  weatherService: {
    name: "National Weather Service",
    url: "https://www.weather.gov/",
  },
  iowaState: {
    name: "Iowa State University",
    url: "https://mesonet.agron.iastate.edu/",
  },
  acis: { name: "ACIS", url: "https://www.rcc-acis.org/" },
  cocorahs: { name: "CoCoRaHS", url: "https://www.cocorahs.org/" },
} as const;

/** Texts that the card's editor shows. */
export const EDITOR_TEXT = {
  labels: {
    [OPTION.showTitle]: "Show the title",
    [OPTION.title]: "Title",
    [OPTION.showLocation]: "Show the location",
    location_section: "Location",
    [OPTION.location]: "Location",
    [OPTION.daysBack]: "Days before today",
    [OPTION.daysAhead]: "Days of forecast",
    [OPTION.showSnow]: "Show snow",
    [OPTION.showRain]: "Show rain",
    [OPTION.topChart]: "On top",
    [OPTION.showEquivalents]: "Show snow as rain, and rain as snow",
    [OPTION.showTemperatures]: "Show the high and the low temperature",
    [OPTION.showWatering]: "Show the summary for watering",
    [OPTION.units]: "Units",
    [OPTION.weeklyTargetUnit]: "Unit of the weekly target",
    [OPTION.weeklyTarget]: "Weekly target of rain and melted snow",
    sources_section: "Weather sources",
    [OPTION.forecastSource]: "Forecast",
    [OPTION.pastSource]: "Rain and melted snow of the past days",
    [OPTION.snowSource]: "Snow of the past days",
    [OPTION.coldestRainUnit]: "Unit of the coldest temperature for rain",
    [OPTION.coldestRain]: "Coldest temperature for rain",
    updates_section: "Updates",
    [OPTION.refreshHours]: "Hours between updates",
    [OPTION.retryMinutes]: "Minutes to wait at first after a service failed",
  },
  helpers: {
    [OPTION.showLocation]:
      "The nearest town in the United States. Elsewhere, the name of the home " +
      "in Home Assistant, or the coordinates of another location.",
    location_section:
      "The card uses the home location of Home Assistant until another one is " +
      "set here. To use the home location again, clear the latitude and " +
      "the longitude.",
    [OPTION.topChart]:
      "The text below the chart has the same order. Without a choice, rain is " +
      "on top.",
    [OPTION.weeklyTargetUnit]:
      "Without a target, the card uses 1 inch or 25 millimeters.",
    sources_section:
      "Automatic uses the services that cover the location. Outside the " +
      "United States, that is always Open-Meteo.",
    [OPTION.forecastSource]:
      "Automatic: the National Weather Service in the United States.",
    [OPTION.pastSource]:
      "Automatic: radar and rain gauges in the lower 48 states.",
    [OPTION.snowSource]:
      "Automatic: the reports of stations within 3 miles (5 km) in the " +
      "United States, or else an estimate.",
    [OPTION.coldestRainUnit]:
      "When a station reports less snow than the water would make, the rest " +
      "counts as rain, but not in colder air. Without a temperature, the " +
      "card uses 23°F (-5°C).",
    updates_section:
      "The card loads new weather only while a dashboard shows it. Cards " +
      "with the same location and weather sources share the answers.",
    [OPTION.refreshHours]:
      "The services tell only once an hour what fell, so the card cannot " +
      "update more often.",
  },
  units: {
    auto: "Same as Home Assistant",
    inches: "Inches and Fahrenheit",
    metric: "Millimeters of rain, centimeters of snow, and Celsius",
  },
  topCharts: { rain: "Rain", snow: "Snow" },
  targetUnits: { in: "Inches", mm: "Millimeters" },
  temperatureUnits: { F: "Fahrenheit", C: "Celsius" },
  waterSources: { auto: "Automatic", open_meteo: "Open-Meteo" },
  snowSources: {
    auto: "Automatic",
    estimate: "Estimate from water and temperature",
  },
  notPositive: "Enter a number above 0.",
} as const;

/** Texts that the card shows. */
export const TEXT = {
  loading: "Loading the weather…",
  loadingNew: "Loading new weather…",
  notLoaded: (cause: string, retry: string) =>
    `Could not load the weather: ${cause} ${retry}`,
  retryEvery: (minutes: number) =>
    `The card tries again every ${String(minutes)} minutes.`,
  retryWhenOnline: "The card tries again when the connection is back.",
  weatherDataBy: "Weather data by",
  asOf: (time: string) => `As of ${time}`,
  refresh: "Refresh now",
  outdated: (cause: string) => `Could not load new weather: ${cause}`,
  lessExact: (services: string) =>
    `No answer from ${services}, so some amounts can be less exact.`,
  latitude: (degrees: string, isNorth: boolean) =>
    `${degrees}° ${isNorth ? "N" : "S"}`,
  longitude: (degrees: string, isEast: boolean) =>
    `${degrees}° ${isEast ? "E" : "W"}`,
  snow: "Snow",
  rain: "Rain",
  unknownLabel: "?",
  /** A bar has no room for a word. */
  loadingLabel: "…",
  estimatePrefix: "~",
  panelTitle: (name: string, unit: string) => `${name} (${unit})`,
  /** What each kind would be as the other one. */
  asOther: { snow: "as rain", rain: "as snow" },
  equivalentTitle: (asOther: string, unit: string) =>
    `below: ${asOther} (${unit})`,
  /** The rows below the dates. The text below the chart says what they mean. */
  temperatureRows: ["H", "L"],
  /** As long as the names of the rain and the snow. */
  temperature: "Temp",
  temperatureForScreenReaders: "Temperature",
  highAndLow: (high: string, low: string) => `high ${high}, low ${low}`,
  keyFell: "Fell",
  keyForecast: "Forecast",
  keyEstimated: "~ Estimated",
  chart: "Precipitation by day",
  dayLabel: (title: string, amounts: readonly string[]) =>
    `${[title, ...amounts].join(". ")}.`,
  amountLabel: (name: string, amount: string) => `${name}: ${amount}`,
  equivalent: {
    snow: (amount: string) => `As rain: ${amount}`,
    rain: (amount: string) => `As snow: ${amount}`,
  },
  today: (date: string) => `Today, ${date}`,
  unknown: "unknown",
  thenUnknown: "then unknown",
  loadingAmount: "loading…",
  measured: (amount: string) => `${amount} (measured)`,
  estimated: (amount: string) => `${amount} (estimated)`,
  until: (amount: string, hour: string) => `${amount} until ${hour}`,
  forecast: (amount: string) => `${amount} forecast`,
  lastDays: "Last 7 days",
  sinceYesterday: (hour: string) => `Since ${hour} yesterday`,
  since: (hour: string, date: string) => `Since ${hour}, ${date}`,
  nextDays: "Next 3 days",
  weeklyTarget: "Weekly target",
  atLeast: (amount: string) => `at least ${amount}`,
  waterTitle: "Water for plants (rain and melted snow)",
  targetReached: "Enough water: the last 7 days reached the target.",
  targetReachedByForecast: "Enough water, if the forecast is right.",
  targetShort: (amount: string) =>
    `${amount} short of the target, even with the forecast.`,
  targetUnknown: (days: number) =>
    "Cannot compare with the target: the water of " +
    `${String(days)} ${days === 1 ? "day" : "days"} is unknown.`,
  /** Why the card has no new weather. */
  loadFailure: {
    offline: "this device has no network connection.",
    noAnswer:
      "Open-Meteo did not answer. The internet connection or the service can " +
      "be down.",
    refused: (status: number) =>
      `Open-Meteo answered with the error ${String(status)}.`,
    unknownTimeZone:
      "this browser does not know the time zone of the location. A newer " +
      "browser can help.",
    unusable: "the card could not read the answer of Open-Meteo.",
  },
  invalidConfig: "The card configuration must be a set of options.",
  notWholeNumber: (option: string, min: number, max: number) =>
    `${option} must be a whole number from ${String(min)} to ${String(max)}.`,
  notText: (option: string) => `${option} must be a text.`,
  notBoolean: (option: string) => `${option} must be true or false.`,
  notOneOf: (option: string, values: readonly string[]) =>
    `${option} must be one of: ${values.join(", ")}.`,
  notLocation: (option: string) =>
    `${option} must have a latitude from -90 to 90 and a longitude from ` +
    "-180 to 180.",
  notPositive: (option: string) => `${option} must be a number above 0.`,
  nothingToShow:
    "Turn on rain, snow, or the summary for watering: set show_rain, " +
    "show_snow, or show_watering to true.",
  targetNeedsUnit: "weekly_target needs weekly_target_unit: in or mm.",
  notColdestRain: (min: number, max: number, unit: string) =>
    `coldest_rain must be a number from ${String(min)} to ${String(max)} ` +
    `in ${unit}.`,
  coldestRainNeedsUnit: "coldest_rain needs coldest_rain_unit: F or C.",
} as const;
