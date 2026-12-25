/**
 * The card element that Home Assistant places on a dashboard. For now it shows
 * a note, because the weather data and the chart are not built yet.
 */
import { LitElement, css, html, type TemplateResult } from "lit";

import { TEXT } from "./constants";
import type { CardConfig, GridOptions } from "./home-assistant";

/** The card's height in a masonry view, in rows of about 50 pixels. */
const CARD_SIZE = 3;

export class PrecipitationCard extends LitElement {
  static override styles = css`
    .content {
      padding: 16px;
    }
  `;

  /**
   * Accepts the configuration from the dashboard.
   *
   * Home Assistant shows the message of an error thrown here on the card.
   */
  setConfig(config: CardConfig): void {
    // The dashboard passes what the user typed, so it can be anything.
    const value: unknown = config;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(TEXT.invalidConfig);
    }
  }

  getCardSize(): number {
    return CARD_SIZE;
  }

  getGridOptions(): GridOptions {
    return { columns: 12, min_columns: 6 };
  }

  override render(): TemplateResult {
    return html`
      <ha-card>
        <div class="content">${TEXT.notReady}</div>
      </ha-card>
    `;
  }
}
