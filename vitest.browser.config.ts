/**
 * Vitest settings for the tests in real browsers, which check what happy-dom
 * cannot: the layout, the colors, and real input. They use the Edge that is
 * already on Windows and on the computers of GitHub Actions, and the WebKit of
 * Playwright. WebKit is the engine of Safari, and of the Home Assistant app on
 * iPhones and iPads.
 */
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";

/**
 * Taps with a finger, which Vitest itself cannot do. Without `force`, Playwright
 * first waits until two animation frames show no movement. In WebKit, that wait
 * sometimes did not end, and nothing on the card moves by itself.
 */
const tap: BrowserCommand<[selector: string]> = async (
  { iframe },
  selector,
) => {
  await iframe.locator(selector).tap({ force: true });
};

// The sample weather is in this time zone, so the card does not need to name it.
const contextOptions = { hasTouch: true, timezoneId: "America/Detroit" };

const edge = {
  browser: "chromium",
  provider: playwright({
    launchOptions: {
      channel: "msedge",
      // The scale of the display would change how the browser rounds sizes.
      args: ["--force-device-scale-factor=1"],
    },
    contextOptions,
  }),
} as const;

const webkit = {
  browser: "webkit",
  provider: playwright({ contextOptions }),
} as const;

const laptop = {
  include: ["test/browser/*.browser.ts"],
  viewport: { width: 1200, height: 900 },
};

/** A page of its own, because a phone never has a mouse on the page. */
const phone = {
  include: ["test/browser/*.phone.ts"],
  viewport: { width: 390, height: 844 },
};

export default defineConfig({
  optimizeDeps: {
    // Vite would find these late, and load the page again during a test.
    include: [
      "lit",
      "lit/directives/class-map.js",
      "lit/directives/style-map.js",
    ],
  },
  test: {
    // A test with many moves of the mouse is slow in WebKit on a busy computer.
    testTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      provider: edge.provider,
      commands: { tap },
      instances: [
        { name: "laptop, Edge", ...edge, ...laptop },
        { name: "phone, Edge", ...edge, ...phone },
        { name: "laptop, WebKit", ...webkit, ...laptop },
        { name: "phone, WebKit", ...webkit, ...phone },
      ],
    },
  },
});
