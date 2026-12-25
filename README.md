# Precipitation Card for Home Assistant

A dashboard card that shows how much snow and rain fell on each of the past
days, and how much to expect in the coming days.

> [!NOTE]
> This card is in development, and there is no release to install yet.

## Planned features

- Snow and rain for each of the past 10 days, and the forecast for each.
- Free weather services that need no account and no key.
- Inches, or millimeters and centimeters, to match the units in Home Assistant.
- A visual editor for every setting.

## Development

The tools need [Node.js](https://nodejs.org/) 22.22.2 or later in version 22, or
24.15 or later.

```shell
npm ci
npm run format
```

`npm run format` formats the files, and `npm run format:check` only checks them.
VS Code offers the extensions that this project uses, and on each save formats
the files that Prettier supports.

## License

[MIT](LICENSE)
