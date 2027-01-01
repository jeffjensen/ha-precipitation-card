# Precipitation Card for Home Assistant

A dashboard card that shows how much snow and rain fell on each of the past
days, and how much to expect in the coming days.

The card with invented weather:

| Light theme                                                                                    | Dark theme                                                    |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| ![The card shows snow and rain by day, and a summary for watering](docs/images/card-light.png) | ![The same card in the dark theme](docs/images/card-dark.png) |

The card can also show only a part of this, such as the weather on one view (tab)
of a dashboard, and the summary for watering on another:

| Only the weather                                                                                       | Only the summary for watering                                                  |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| ![The card shows snow and rain by day, without the summary for watering](docs/images/card-weather.png) | ![The card shows only the summary for watering](docs/images/card-watering.png) |

## Features

- Snow and rain for each of the past 10 days, and the forecast for the next 7.
  The options allow up to 30 days back and 14 days ahead.
- The high and the low temperature of each of these days.
- A summary for watering: the rain and melted snow of the last 7 days and the
  next 3, compared with a weekly target.
- Free weather services that need no account and no key, with a choice between
  them. The card asks them once an hour, or less often if the options say so. It
  shows the time of the last update, and has a button to refresh at once.
- Inches and °F, or millimeters, centimeters, and °C, to match the units in Home
  Assistant.
- A visual editor for every setting.

## Installation

The card needs Home Assistant 2026.11 or later.

1. In Home Assistant, go to **Settings** > **Marketplace**.
2. Search for **Precipitation Card**, and select it.
3. Select **Install**, and confirm it.
4. Reload the browser when Home Assistant asks for it.

This button opens the card in the Marketplace without a search:

[![Open the card in the Marketplace of Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=jeffjensen&repository=ha-precipitation-card&category=plugin)

If the search does not find the card, clear the filters of the Marketplace. If it
still does not find the card, select **Add from link**, and enter
`https://github.com/jeffjensen/ha-precipitation-card`. This way needs a GitHub
connection in the Marketplace.

## Add the Card to a Dashboard

1. Edit the dashboard, and add a card.
2. Select **By card**, search for **Precipitation history and forecast**, and
   select it.
3. Change the options in the editor, or keep the defaults.

If the card picker does not find the card, reload the browser. If **Settings**
shows the repair **Restart required for Precipitation Card**, restart Home
Assistant first.

The card works without any option, and then shows the weather of the home
location of Home Assistant.

## Options

The visual editor has every option. In YAML, they have these names:

| Option               | Values                        | Default           | What it does                                                          |
| -------------------- | ----------------------------- | ----------------- | --------------------------------------------------------------------- |
| `title`              | A text                        | `Precipitation`   | Sets the title of the card.                                           |
| `show_title`         | `true` or `false`             | `true`            | Shows the title.                                                      |
| `show_location`      | `true` or `false`             | `true`            | Shows the name of the location, or its coordinates.                   |
| `location`           | `latitude` and `longitude`    | The home location | Shows the weather of another location.                                |
| `show_rain`          | `true` or `false`             | `true`            | Shows rain.                                                           |
| `show_snow`          | `true` or `false`             | `true`            | Shows snow.                                                           |
| `days_back`          | 0 to 30                       | 10                | Sets the number of days before today.                                 |
| `days_ahead`         | 0 to 14                       | 7                 | Sets the number of days of forecast after today.                      |
| `top_chart`          | `rain` or `snow`              | `rain`            | Sets which chart is on top, and the order of the text below them.     |
| `show_equivalents`   | `true` or `false`             | `true`            | Shows snow as rain, and rain as snow, when the card shows both.       |
| `show_temperatures`  | `true` or `false`             | `true`            | Shows the high and the low temperature of each day.                   |
| `show_watering`      | `true` or `false`             | `true`            | Shows the summary for watering.                                       |
| `units`              | `auto`, `inches`, or `metric` | `auto`            | Sets the units. With `auto`, they are the units of Home Assistant.    |
| `weekly_target`      | A number above 0              | 1 inch, or 25 mm  | Sets the rain and melted snow that the plants need in a week.         |
| `weekly_target_unit` | `in` or `mm`                  | None              | Sets the unit of `weekly_target`. A target needs it.                  |
| `forecast_source`    | `auto` or `open_meteo`        | `auto`            | Sets where the forecast comes from.                                   |
| `past_source`        | `auto` or `open_meteo`        | `auto`            | Sets where the rain and melted snow of the past days come from.       |
| `snow_source`        | `auto` or `estimate`          | `auto`            | Uses the snow reports of nearby stations, or only estimates the snow. |
| `coldest_rain`       | -40 to 32°F, or -40 to 0°C    | 23°F (-5°C)       | Sets the coldest air with rain, when a station reports little snow.   |
| `coldest_rain_unit`  | `F` or `C`                    | None              | Sets the unit of `coldest_rain`. A temperature needs it.              |
| `refresh_hours`      | 1 to 24                       | 1                 | Sets the hours between two updates of the weather.                    |
| `retry_minutes`      | 5 to 60                       | 10                | Sets the minutes to wait at first after a service failed.             |

This example shows the past two weeks and the forecast at the airport of
Buffalo, New York, with a higher weekly target:

```yaml
type: custom:ha-precipitation-card
title: Snow and rain in Buffalo
location:
  latitude: 42.94
  longitude: -78.73
days_back: 14
weekly_target: 1.5
weekly_target_unit: in
```

A card needs rain, snow, or the summary for watering. This card shows the rain
and the snow without the summary, such as for a view about the weather:

```yaml
type: custom:ha-precipitation-card
show_watering: false
```

This card shows only the summary, such as for a view about the garden. Without
rain and snow, the options for the days, for the temperatures, and for the
coldest rain change nothing:

```yaml
type: custom:ha-precipitation-card
title: Watering
show_rain: false
show_snow: false
```

## Read the Card

The part of a bar in the full color is what fell, and the faded part on top of
it is the forecast. The number above the bar is the total of both. The small
number below it is the same water as the other kind: rain as snow, or snow as
rain.

To see the amounts of another day below the chart, point at the day, tap it, or
use the arrow keys. On a narrow card, that is also the way to the numbers for
which the chart has no room. The text for the snow of today can say "1.4 in
(estimated) until 2 PM, 2.5 in forecast": about 1.4 inches fell before 2 PM, and
the forecast expects 2.5 inches more by midnight. Days and hours are those of
the location.

Below the dates, **H** is the high temperature of each day, and **L** is the low
one. They are in °F with inches, and in °C with millimeters. Those of today
include the forecast for the rest of the day. The text below the chart has them
too. The option `show_temperatures` turns them off in both places.

Some amounts have a sign:

| Sign | What it means                                                                        |
| ---- | ------------------------------------------------------------------------------------ |
| `~`  | The card estimated the snow that already fell.                                       |
| `?`  | A part of the amount is unknown, so there is no total.                               |
| `…`  | A part of the amount is unknown, but newer weather is on its way.                    |
| `<`  | Something fell, or the forecast expects it, but less than the number after the sign. |

The card estimates snow from the water and the temperatures when it has no
report of a station. In the United States, a report of a station within 3 miles
(5 km) usually arrives on the next day, and the `~` then goes away. Without such
a station, with `snow_source: estimate`, and in other countries, it stays. The
text below the chart says "estimated" or "measured".

In the summary for watering, the last 7 days are today so far and the 6 days
before it. The next 3 days also include the rest of today. "At least" before an
amount means that the water of some hours is unknown.

The time after "As of" is when the card asked the services. The forecast itself
can be older, because a service does not make a new one each hour.

When something is wrong, a message above that time says so:

- "No answer from National Weather Service, so some amounts can be less exact":
  the card uses Open-Meteo or an estimate instead of the service that it names,
  and keeps the earlier amounts of the days that are over.
- "Could not load new weather", with the reason: the card still shows the weather
  from the time after "As of".

The card tries again by itself, the first time after 10 minutes, or a few seconds
after a lost network connection is back. **Refresh now** tries at once. The
option `retry_minutes` changes the 10 minutes.

## Weather Data

The weather comes from [Open-Meteo](https://open-meteo.com/) for any place. In
the United States, the card also uses the
[National Weather Service](https://www.weather.gov/),
[Iowa State University](https://mesonet.agron.iastate.edu/), and the snow
reports of [ACIS](https://www.rcc-acis.org/), most of which come from the
volunteers of [CoCoRaHS](https://www.cocorahs.org/).

The options `forecast_source`, `past_source`, and `snow_source` can turn off the
services of the United States. The card then does not ask them, and uses
Open-Meteo or an estimate instead.

> [!IMPORTANT]
> The browser sends the location of the card to the services that the card asks,
> rounded to about 1 km (0.6 miles). It is the home location of Home Assistant, unless the
> options of the card name another location.

The card shows the nearest town in the United States. Elsewhere, and with
`forecast_source: open_meteo`, it shows the name of the home in Home Assistant,
or the coordinates of another location. To share a picture of the card without
the location, set `show_location` to `false`.

[Where the weather comes from](https://github.com/jeffjensen/ha-precipitation-card/tree/main/docs/weather-sources.adoc) explains what each
service is for, and how accurate it is.

## Browsers

The card works in these versions, and in later ones:

| Browser                                                | Oldest version |
| ------------------------------------------------------ | -------------- |
| Chrome, Edge, and the Home Assistant app on Android    | 85             |
| Safari and the Home Assistant app on an iPhone or iPad | 15.4           |
| Firefox                                                | 98             |

For the app on Android, the version of **Android System WebView** counts, but on
Android 7, 8, and 9, usually that of **Chrome**. On an iPhone or iPad, that of
iOS or iPadOS counts. Home Assistant itself also works in older versions of
Chrome, but the card cannot load there.

In Chrome before 105, Safari before 16, and Firefox before 110, the chart writes
only its largest amount at a bar. With many days, or on a narrow card, the dates
and the temperatures overlap there. The text below the chart has the date, the
amounts, and the temperatures of the selected day.

An older browser can miss a time zone that got its name later, such as those of
Ukraine and of Ciudad Juárez in Mexico, both from 2022. For a location there, the
card then shows no weather, and says why.

<!-- ha-marketplace:exclude-start -->

## Tests

Before each release, automatic tests use the card in the oldest Home Assistant
that it supports and in the newest one, and in the browsers Edge and WebKit, the
engine of Safari.

A test also runs regularly in the beta of Home Assistant, to find a problem
before an update brings it.

## Development

[Develop the card](docs/development.adoc) explains how to set up a computer, run
the checks, and build the card.

<!-- ha-marketplace:exclude-end -->

## License

[MIT](LICENSE)
