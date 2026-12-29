# Precipitation Card for Home Assistant

A dashboard card that shows how much snow and rain fell on each of the past
days, and how much to expect in the coming days.

The card with invented weather:

| Light theme                                                                                    | Dark theme                                                    |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| ![The card shows snow and rain by day, and a summary for watering](docs/images/card-light.png) | ![The same card in the dark theme](docs/images/card-dark.png) |

## Features

- Snow and rain for each of the past 10 days, and the forecast for the next 7.
  The options allow up to 30 days back and 14 days ahead.
- A summary for watering: the rain and melted snow of the last 7 days and the
  next 3, compared with a weekly target.
- Free weather services that need no account and no key, with a choice between
  them. The card asks them once an hour, or less often if the options say so. It
  shows the time of the last update, and has a button to refresh at once.
- Inches, or millimeters and centimeters, to match the units in Home Assistant.
- A visual editor for every setting.

<!-- ha-marketplace:exclude-start -->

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

<!-- ha-marketplace:exclude-end -->

## Add the card to a dashboard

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

A card needs rain, snow, or the summary for watering. Without rain and snow, the
options for the days and for the coldest rain change nothing. This card shows
only the summary, such as for a view about the garden:

```yaml
type: custom:ha-precipitation-card
title: Watering
show_rain: false
show_snow: false
```

## Weather data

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

<!-- ha-marketplace:exclude-start -->

## Development

[Develop the card](docs/development.adoc) explains how to set up a computer, run
the checks, and build the card.

<!-- ha-marketplace:exclude-end -->

## License

[MIT](LICENSE)
