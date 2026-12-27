/**
 * Draws the lines below the weather: when the card loaded it, which services
 * gave the data, and what is wrong with it. The license of Open-Meteo requires a
 * link next to its data.
 */
import { type TemplateResult, css, html, nothing } from "lit";

import { SERVICES, TEXT } from "./constants";
import type { HomeAssistant } from "./home-assistant";
import { createTimeFormat } from "./time-format";
import type { SourceId, Weather } from "./weather-loader";

export const creditsStyles = css`
  .notice,
  .as-of,
  .credits {
    font-size: 12px;
    line-height: 16px;
    color: var(--secondary-text-color);
  }

  .notice {
    margin-top: 12px;
  }

  .update {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    margin: 8px 0 2px;
  }

  .credits a {
    color: inherit;
  }
`;

/** Writes lists as the other texts of the card, which are in English. */
const LIST = new Intl.ListFormat("en-US");

function renderLink(source: SourceId): TemplateResult {
  const { name, url } = SERVICES[source];
  return html`<a href=${url} target="_blank" rel="noreferrer">${name}</a>`;
}

function renderCredits(sources: readonly SourceId[]): TemplateResult {
  // The list has the numbers of the services, and commas between them.
  const parts = LIST.formatToParts(sources.map((_, index) => String(index)));
  const links = parts.map(({ type, value }) => {
    const source = type === "element" ? sources[Number(value)] : undefined;
    return source ? renderLink(source) : value;
  });
  return html`<div class="credits">${TEXT.weatherDataBy} ${links}</div>`;
}

function writeNotice(
  { failedSources }: Weather,
  loadFailure: string | null,
): string | null {
  if (loadFailure !== null) {
    return TEXT.outdated(loadFailure);
  }
  if (failedSources.length === 0) {
    return null;
  }
  const names = failedSources.map((source) => SERVICES[source].name);
  return TEXT.lessExact(LIST.format(names));
}

/**
 * @param weather `null` when the first attempt to load it failed. Only the button
 *   is then below the message, and it stays the same button for the weather.
 * @param loadFailure why the card could not load newer weather, or `null`
 * @param refreshButton loads newer weather, next to the time of this one
 */
export function renderWeatherCredits(
  weather: Weather | null,
  loadFailure: string | null,
  hass: HomeAssistant,
  refreshButton: TemplateResult,
): TemplateResult {
  const notice = weather && writeNotice(weather, loadFailure);
  const time = weather && createTimeFormat(hass).format(weather.loadedAt);
  return html`
    ${notice === null ? nothing : html`<div class="notice">${notice}</div>`}
    <div class="update">
      ${
        time === null
          ? nothing
          : html`<span class="as-of">${TEXT.asOf(time)}</span>`
      }
      ${refreshButton}
    </div>
    ${weather ? renderCredits(weather.sources) : nothing}
  `;
}
