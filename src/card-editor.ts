/**
 * Describes the form that Home Assistant shows in the card's editor. The form
 * leaves an option out of the configuration until the user changes it.
 */
import {
  COLDEST_RAIN,
  DAYS_AHEAD,
  DAYS_BACK,
  REFRESH_HOURS,
  RETRY_MINUTES,
  SNOW_SOURCES,
  TARGET_UNITS,
  TEMPERATURE_UNITS,
  TOP_CHARTS,
  UNITS_SETTINGS,
  WATER_SOURCES,
  type WholeNumberLimits,
} from "./config";
import { DEFAULT_TITLE, EDITOR_TEXT, OPTION } from "./constants";
import type {
  ConfigForm,
  FieldCondition,
  FormCondition,
  FormField,
  FormSection,
  FormSelector,
} from "./home-assistant";

/** The smallest target that the form accepts, because 0 is not a target. */
const SMALLEST_TARGET = 0.01;

const LABELS: Readonly<Record<string, string>> = EDITOR_TEXT.labels;
const HELPERS: Readonly<Record<string, string>> = EDITOR_TEXT.helpers;

function createSlider(name: string, limits: WholeNumberLimits): FormField {
  const { default: defaultValue, min, max } = limits;
  return {
    name,
    default: defaultValue,
    selector: { number: { min, max, mode: "slider" } },
  };
}

function createSwitch(name: string): FormField {
  return { name, default: true, selector: { boolean: {} } };
}

/** Holds while a switch is on, which it is until the user turns it off. */
function isOn(name: string): FieldCondition {
  return { field: name, operator: "not_eq", value: false };
}

/** Holds while the card has a chart: of the rain, of the snow, or of both. */
const SHOWS_CHART: FormCondition = {
  condition: "or",
  conditions: [isOn(OPTION.showSnow), isOn(OPTION.showRain)],
};

function createDropdown<T extends string>(
  values: readonly T[],
  labels: Readonly<Record<T, string>>,
): FormSelector {
  const options = values.map((value) => ({ value, label: labels[value] }));
  return { select: { mode: "dropdown", options } };
}

function createLocationSection(): FormSection {
  return {
    // The map is large, so it stays closed until the user needs it.
    name: "location_section",
    type: "expandable",
    flatten: true,
    schema: [{ name: OPTION.location, selector: { location: {} } }],
  };
}

/**
 * Holds when an amount has its unit. The card rejects one without a unit, so
 * the form asks for the unit first. An amount that is there already stays
 * visible, so that the user can correct it.
 */
function hasUnitOrAmount(unit: string, amount: string): FormCondition {
  return {
    condition: "or",
    conditions: [
      { field: unit, operator: "exists" },
      { field: amount, operator: "exists" },
    ],
  };
}

function createTargetSection(): FormSection {
  const showsSummary = isOn(OPTION.showWatering);
  return {
    name: "",
    type: "grid",
    flatten: true,
    schema: [
      {
        name: OPTION.weeklyTargetUnit,
        visible: [showsSummary],
        selector: createDropdown(TARGET_UNITS, EDITOR_TEXT.targetUnits),
      },
      {
        name: OPTION.weeklyTarget,
        visible: [
          showsSummary,
          hasUnitOrAmount(OPTION.weeklyTargetUnit, OPTION.weeklyTarget),
        ],
        selector: {
          number: {
            min: SMALLEST_TARGET,
            step: "any",
            mode: "box",
            validation_message: EDITOR_TEXT.notPositive,
          },
        },
      },
    ],
  };
}

function createSourcesSection(): FormSection {
  const { waterSources, snowSources, temperatureUnits } = EDITOR_TEXT;
  return {
    // Most users keep the automatic choice, so the section stays closed.
    name: "sources_section",
    type: "expandable",
    flatten: true,
    schema: [
      {
        name: OPTION.forecastSource,
        selector: createDropdown(WATER_SOURCES, waterSources),
      },
      {
        name: OPTION.pastSource,
        selector: createDropdown(WATER_SOURCES, waterSources),
      },
      // A report of snow also changes the rain of the day, so a card that shows
      // only rain needs this choice too. A card without a chart keeps it, because
      // it also decides whether the browser asks ACIS.
      {
        name: OPTION.snowSource,
        selector: createDropdown(SNOW_SOURCES, snowSources),
      },
      {
        name: OPTION.coldestRainUnit,
        visible: [SHOWS_CHART],
        selector: createDropdown(TEMPERATURE_UNITS, temperatureUnits),
      },
      {
        name: OPTION.coldestRain,
        visible: [
          SHOWS_CHART,
          hasUnitOrAmount(OPTION.coldestRainUnit, OPTION.coldestRain),
        ],
        // The form cannot use other limits for Celsius, but the card checks it.
        selector: { number: { ...COLDEST_RAIN.F, step: "any", mode: "box" } },
      },
    ],
  };
}

function createUpdatesSection(): FormSection {
  return {
    name: "updates_section",
    type: "expandable",
    flatten: true,
    schema: [
      createSlider(OPTION.refreshHours, REFRESH_HOURS),
      createSlider(OPTION.retryMinutes, RETRY_MINUTES),
    ],
  };
}

export function createConfigForm(): ConfigForm {
  const showsBoth = [isOn(OPTION.showSnow), isOn(OPTION.showRain)];
  return {
    schema: [
      createSwitch(OPTION.showTitle),
      {
        name: OPTION.title,
        default: DEFAULT_TITLE,
        visible: [isOn(OPTION.showTitle)],
        selector: { text: {} },
      },
      createSwitch(OPTION.showLocation),
      createLocationSection(),
      createSwitch(OPTION.showRain),
      createSwitch(OPTION.showSnow),
      // The form hides these two without a chart. Above the switches, they would
      // move the switch that the user just turned off.
      { ...createSlider(OPTION.daysBack, DAYS_BACK), visible: [SHOWS_CHART] },
      { ...createSlider(OPTION.daysAhead, DAYS_AHEAD), visible: [SHOWS_CHART] },
      {
        name: OPTION.topChart,
        visible: showsBoth,
        selector: createDropdown(TOP_CHARTS, EDITOR_TEXT.topCharts),
      },
      { ...createSwitch(OPTION.showEquivalents), visible: showsBoth },
      { ...createSwitch(OPTION.showTemperatures), visible: [SHOWS_CHART] },
      createSwitch(OPTION.showWatering),
      {
        name: OPTION.units,
        selector: createDropdown(UNITS_SETTINGS, EDITOR_TEXT.units),
      },
      createTargetSection(),
      createSourcesSection(),
      createUpdatesSection(),
    ],
    computeLabel: ({ name }) => LABELS[name],
    computeHelper: ({ name }) => HELPERS[name],
  };
}

/**
 * Returns the options of a new card. A list in the form cannot show a default,
 * so the values of the lists are in the configuration from the start.
 */
export function createStubConfig(): Readonly<Record<string, unknown>> {
  return {
    [OPTION.topChart]: TOP_CHARTS[0],
    [OPTION.units]: "auto",
    [OPTION.forecastSource]: "auto",
    [OPTION.pastSource]: "auto",
    [OPTION.snowSource]: "auto",
  };
}
