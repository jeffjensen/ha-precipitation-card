/** Vitest settings: runs the tests, and fails when they cover too little code. */
import { defineConfig } from "vitest/config";

const MINIMUM_COVERAGE = 95;

export default defineConfig({
  test: {
    environment: "happy-dom",
    setupFiles: ["test/no-network.ts"],
    include: ["test/**/*.test.{ts,js}"],
    coverage: {
      include: ["src/**/*.ts", "scripts/lib/**/*.js"],
      reporter: ["text", "html"],
      thresholds: {
        branches: MINIMUM_COVERAGE,
        functions: MINIMUM_COVERAGE,
        lines: MINIMUM_COVERAGE,
        statements: MINIMUM_COVERAGE,
      },
    },
  },
});
