/**
 * Draws the button with which the user loads the weather at once, without a wait
 * for the next update.
 */
import { type TemplateResult, css, html } from "lit";

import { TEXT } from "./constants";

export const refreshStyles = css`
  /* The button is 24 pixels high, so that a finger can hit it. */
  .refresh {
    margin: 0;
    padding: 3px 10px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    font: inherit;
    font-size: 12px;
    line-height: 16px;
    color: var(--primary-text-color);
    background: none;
    cursor: pointer;
  }

  .refresh[aria-disabled="true"] {
    opacity: 0.5;
    cursor: default;
  }
`;

/**
 * While the card loads, the button does nothing. It does not use the attribute
 * `disabled`, because the browser would then take the focus of the keyboard away.
 */
export function renderRefreshButton(
  isLoading: boolean,
  onRefresh: () => void,
): TemplateResult {
  return html`<button
    type="button"
    class="refresh"
    aria-disabled=${String(isLoading)}
    @click=${onRefresh}
  >
    ${TEXT.refresh}
  </button>`;
}
