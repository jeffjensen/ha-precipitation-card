# Precipitation Card for Home Assistant

A dashboard card that shows how much snow and rain fell on each of the past
days, and how much to expect in the coming days.

> [!NOTE]
> This card is in development, and there is no release to install yet.

The card with invented weather:

| Light theme                                                                                    | Dark theme                                                    |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| ![The card shows snow and rain by day, and a summary for watering](docs/images/card-light.png) | ![The same card in the dark theme](docs/images/card-dark.png) |

## Features

- Snow and rain for each of the past 10 days, and the forecast for the next 7.
  The options allow up to 30 days back and 14 days ahead.
- A summary for watering: the rain and melted snow of the last 7 days and the
  next 3, compared with a weekly target.
- Free weather services that need no account and no key.
- Inches, or millimeters and centimeters, to match the units in Home Assistant.
- A visual editor for every setting.

## Weather data

The weather comes from [Open-Meteo](https://open-meteo.com/) for any place. In
the United States, the card also uses the
[National Weather Service](https://www.weather.gov/),
[Iowa State University](https://mesonet.agron.iastate.edu/), and the snow
reports of [ACIS](https://www.rcc-acis.org/), most of which come from the
volunteers of [CoCoRaHS](https://www.cocorahs.org/).

> [!IMPORTANT]
> The browser sends the location of the card to these services, rounded to about
> 1 km (0.6 miles). It is the home location of Home Assistant, unless the
> options of the card name another place.

[Where the weather comes from](https://github.com/jeffjensen/ha-precipitation-card/tree/main/docs/weather-sources.adoc) explains what each
service is for, and how accurate it is.

## Development

[Develop the card](docs/development.adoc) explains how to set up a computer, run
the checks, and build the card.

## License

[MIT](LICENSE)
