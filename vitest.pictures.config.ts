/**
 * Vitest settings for `npm run pictures`, which takes the pictures of the card
 * for `README.md`. It has no tests: it uses Vitest because the browser tests
 * already imitate a dashboard there.
 */
import { resolve } from "node:path";

import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

import browserTests from "./vitest.browser.config.ts";

export default defineConfig({
  optimizeDeps: browserTests.optimizeDeps ?? {},
  test: {
    // Vitest keeps a cache for each name, so `npm run check` can take the pictures
    // while the browser tests run.
    name: "pictures",
    testTimeout: 60_000,
    // Replaces a picture that differs, instead of a failure.
    update: true,
    browser: {
      enabled: true,
      headless: true,
      expect: {
        toMatchScreenshot: {
          // A busy computer can need long to draw the card twice in the same way.
          timeout: 30_000,
          comparatorName: "pixelmatch",
          comparatorOptions: {
            // Notices a slightly lighter text, but not that another version of the
            // browser smooths the edges of the letters in its own way.
            threshold: 0.05,
          },
          // The text looks different on other systems, so only Windows replaces the
          // pictures of the README. Git ignores the other folder.
          resolveScreenshotPath: ({ root, platform, arg, ext }) =>
            resolve(
              root,
              platform === "win32" ? "docs/images" : ".vitest/pictures",
              `${arg}${ext}`,
            ),
        },
      },
      provider: playwright({
        launchOptions: { channel: "msedge" },
        contextOptions: {
          // Sharp on the screens of phones and most laptops.
          deviceScaleFactor: 2,
          // The time zone of the sample weather, as in the browser tests.
          timezoneId: "America/Detroit",
        },
      }),
      instances: [
        {
          browser: "chromium",
          include: ["test/browser/readme.pictures.ts"],
          // Much higher than the card, because a picture ends where the page ends.
          viewport: { width: 600, height: 2000 },
        },
      ],
    },
  },
});
