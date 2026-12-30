/**
 * Vitest settings for the tests in a real Home Assistant, which runs in Docker.
 * `npm run check` leaves them out, because not every computer has Docker.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/home-assistant/*.docker.ts"],
    // Otherwise, Vitest hides why a test skipped the editor.
    silent: false,
    // Longer than the limit of a single step, which openPage() sets.
    testTimeout: 240_000,
    // No limit: the first run downloads Home Assistant, which can take long. After
    // a limit, Vitest would go on, and leave the Home Assistant running.
    hookTimeout: 0,
  },
});
