/**
 * Describes the form that Home Assistant shows in the card's editor. The form
 * leaves an option out of the configuration until the user changes it.
 */
import {
  DAYS_AHEAD,
  DAYS_BACK,
  type DaysLimit,
  SNOW_SOURCES,
  TARGET_UNITS,
  UNITS_SETTINGS,
  WATER_SOURCES,
} from "./config";
import { EDITOR_TEXT, OPTION } from "./constants";
import type {
  ConfigForm,
  FieldCondition,
  FormField,
  FormSection,
  FormSelector,
} from "./home-assistant";

/** The smallest target that the form accepts, because 0 is not a target. */
const SMALLEST_TARGET = 0.01;

const LABELS: Readonly<Record<string, string>> = EDITOR_TEXT.labels;
const HELPERS: Readonly<Record<string, string>> = EDITOR_TEXT.helpers;

function createDaysField(name: string, limit: DaysLimit): FormField {
  return {
    name,
    default: limit.default,
    selector: { number: { min: 0, max: limit.max, mode: "slider" } },
  };
}

function createSwitch(name: string): FormField {
  return { name, default: true, selector: { boolean: {} } };
}

/** Holds while a switch is on, which it is until the user turns it off. */
function isOn(name: string): FieldCondition {
  return { field: name, operator: "not_eq", value: false };
}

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

function createTargetSection(): FormSection {
  const showsSummary = isOn(OPTION.showWatering);
  // The card rejects a target without a unit, so the unit comes first. A target
  // that is there already stays visible, so that the user can correct it.
  const hasUnitOrTarget = {
    condition: "or",
    conditions: [
      { field: OPTION.weeklyTargetUnit, operator: "exists" },
      { field: OPTION.weeklyTarget, operator: "exists" },
    ],
  } as const;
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
        visible: [showsSummary, hasUnitOrTarget],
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
  const { waterSources, snowSources } = EDITOR_TEXT;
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
      // only rain needs this choice too.
      {
        name: OPTION.snowSource,
        selector: createDropdown(SNOW_SOURCES, snowSources),
      },
    ],
  };
}

export function createConfigForm(): ConfigForm {
  return {
    schema: [
      createLocationSection(),
      createDaysField(OPTION.daysBack, DAYS_BACK),
      createDaysField(OPTION.daysAhead, DAYS_AHEAD),
      createSwitch(OPTION.showSnow),
      createSwitch(OPTION.showRain),
      {
        ...createSwitch(OPTION.showEquivalents),
        visible: [isOn(OPTION.showSnow), isOn(OPTION.showRain)],
      },
      createSwitch(OPTION.showWatering),
      {
        name: OPTION.units,
        selector: createDropdown(UNITS_SETTINGS, EDITOR_TEXT.units),
      },
      createTargetSection(),
      createSourcesSection(),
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
    [OPTION.units]: "auto",
    [OPTION.forecastSource]: "auto",
    [OPTION.pastSource]: "auto",
    [OPTION.snowSource]: "auto",
  };
}
