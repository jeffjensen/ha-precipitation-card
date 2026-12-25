/** ESLint settings: finds likely mistakes in the code. Prettier does the format. */
import eslint from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import { configs as litConfigs } from "eslint-plugin-lit";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["dist/", "coverage/"]),
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  litConfigs["flat/recommended"],
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["*.config.js", "*.config.ts"],
          defaultProject: "scripts/tsconfig.json",
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // The TypeScript check finds undefined names, also in JavaScript files.
      "no-undef": "off",
    },
  },
);
