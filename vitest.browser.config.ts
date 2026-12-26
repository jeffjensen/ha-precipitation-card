/**
 * Vitest settings for the tests in a real browser, which check what happy-dom
 * cannot: the layout, the colors, and real input. They use the Edge that is
 * already on Windows and on the computers of GitHub Actions.
 */
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";

/** Taps with a finger, which Vitest itself cannot do. */
const tap: BrowserCommand<[selector: string]> = async (
  { iframe },
  selector,
) => {
  await iframe.locator(selector).tap();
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
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: {
          channel: "msedge",
          // The scale of the display would change how the browser rounds sizes.
          args: ["--force-device-scale-factor=1"],
        },
        contextOptions: { hasTouch: true },
      }),
      commands: { tap },
      instances: [
        {
          name: "laptop",
          browser: "chromium",
          include: ["test/browser/*.browser.ts"],
          viewport: { width: 1200, height: 900 },
        },
        {
          // A page of its own, because a phone never has a mouse on the page.
          name: "phone",
          browser: "chromium",
          include: ["test/browser/*.phone.ts"],
          viewport: { width: 390, height: 844 },
        },
      ],
    },
  },
});
