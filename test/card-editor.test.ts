/**
 * Tests the form that Home Assistant's card editor shows for the options.
 */
import { describe, expect, it } from "vitest";

import { createConfigForm, createStubConfig } from "../src/card-editor";
import { parseConfig } from "../src/config";
import { OPTION } from "../src/constants";
import type { FormField, FormSection } from "../src/home-assistant";

const TYPE = "custom:ha-precipitation-card";

const form = createConfigForm();

function isSection(item: FormField | FormSection): item is FormSection {
  return "schema" in item;
}

const items = form.schema.flatMap((item) =>
  isSection(item) ? [item, ...item.schema] : [item],
);
const fields = form.schema.flatMap((item) =>
  isSection(item) ? item.schema : [item],
);

function findField(name: string): FormField {
  const field = fields.find((candidate) => candidate.name === name);
  if (!field) {
    throw new Error(`Found no field ${name}`);
  }
  return field;
}

describe("createConfigForm", () => {
  it("has one field for every option", () => {
    const names = fields.map(({ name }) => name);
    const options = Object.values(OPTION);

    expect(names).toHaveLength(options.length);
    expect(new Set(names)).toEqual(new Set(options));
  });

  it("gives every field and section a label", () => {
    for (const item of items.filter(({ name }) => name !== "")) {
      expect(form.computeLabel(item), item.name).toBeTruthy();
    }
  });

  it("keeps the values of its sections at the top of the configuration", () => {
    for (const section of form.schema.filter(isSection)) {
      expect(section.name === "" || section.flatten, section.name).toBe(true);
    }
  });

  it("shows the same defaults as the card uses", () => {
    const defaults = fields.flatMap(({ name, default: value }) =>
      value === undefined ? [] : [[name, value]],
    );

    expect(defaults).toHaveLength(12);
    expect(
      parseConfig({ type: TYPE, ...Object.fromEntries(defaults) }),
    ).toEqual(parseConfig({ type: TYPE }));
  });

  it.each([
    OPTION.daysBack,
    OPTION.daysAhead,
    OPTION.refreshHours,
    OPTION.retryMinutes,
  ])("offers for %s only what the card accepts", (name) => {
    const { selector } = findField(name);
    if (!("number" in selector)) {
      throw new Error("Expected a number field");
    }
    const { min = 0, max = 0 } = selector.number;

    expect(() => parseConfig({ [name]: min })).not.toThrow();
    expect(() => parseConfig({ [name]: max })).not.toThrow();
    expect(() => parseConfig({ [name]: min - 1 })).toThrow(name);
    expect(() => parseConfig({ [name]: max + 1 })).toThrow(name);
  });

  it("offers every choice that the card accepts", () => {
    const valuesOf = (name: string) => {
      const { selector } = findField(name);
      return "select" in selector
        ? selector.select.options.map(({ value }) => value)
        : [];
    };

    expect(valuesOf(OPTION.units)).toEqual(["auto", "inches", "metric"]);
    expect(valuesOf(OPTION.weeklyTargetUnit)).toEqual(["in", "mm"]);
    expect(valuesOf(OPTION.forecastSource)).toEqual(["auto", "open_meteo"]);
    expect(valuesOf(OPTION.pastSource)).toEqual(["auto", "open_meteo"]);
    expect(valuesOf(OPTION.snowSource)).toEqual(["auto", "estimate"]);
    expect(valuesOf(OPTION.coldestRainUnit)).toEqual(["F", "C"]);
  });

  it("has a switch for each part of the card", () => {
    const switches = fields.filter(({ selector }) => "boolean" in selector);

    expect(switches.map((field) => form.computeLabel(field))).toEqual([
      "Show the title",
      "Show the location",
      "Show rain",
      "Show snow",
      "Show snow as rain, and rain as snow",
      "Show the high and the low temperature",
      "Show the summary for watering",
    ]);
  });

  it.each([
    ["snow as rain", OPTION.showEquivalents],
    ["the order of the charts", OPTION.topChart],
  ])("offers %s only when the card shows both", (_name, option) => {
    expect(findField(option).visible).toEqual([
      { field: OPTION.showSnow, operator: "not_eq", value: false },
      { field: OPTION.showRain, operator: "not_eq", value: false },
    ]);
    expect(findField(OPTION.showSnow).visible).toBeUndefined();
  });

  it.each([OPTION.daysBack, OPTION.daysAhead, OPTION.showTemperatures])(
    "asks for %s only when the card shows rain or snow",
    (option) => {
      const names = fields.map(({ name }) => name);

      expect(findField(option).visible).toEqual([
        {
          condition: "or",
          conditions: [
            { field: OPTION.showSnow, operator: "not_eq", value: false },
            { field: OPTION.showRain, operator: "not_eq", value: false },
          ],
        },
      ]);
      // Otherwise, the switch would move away from the mouse that turns it off.
      expect(names.indexOf(option)).toBeGreaterThan(
        Math.max(
          names.indexOf(OPTION.showSnow),
          names.indexOf(OPTION.showRain),
        ),
      );
    },
  );

  it.each([OPTION.coldestRainUnit, OPTION.coldestRain])(
    "asks for %s only when the card shows rain or snow",
    (option) => {
      expect(findField(option).visible).toContainEqual({
        condition: "or",
        conditions: [
          { field: OPTION.showSnow, operator: "not_eq", value: false },
          { field: OPTION.showRain, operator: "not_eq", value: false },
        ],
      });
    },
  );

  it("asks for the target only when the card shows the summary", () => {
    const showsSummary = {
      field: OPTION.showWatering,
      operator: "not_eq",
      value: false,
    };

    expect(findField(OPTION.weeklyTargetUnit).visible).toContainEqual(
      showsSummary,
    );
    expect(findField(OPTION.weeklyTarget).visible).toContainEqual(showsSummary);
  });

  it("asks for the unit before the target", () => {
    // A target that is there already stays visible, even without a unit.
    expect(findField(OPTION.weeklyTarget).visible).toContainEqual({
      condition: "or",
      conditions: [
        { field: OPTION.weeklyTargetUnit, operator: "exists" },
        { field: OPTION.weeklyTarget, operator: "exists" },
      ],
    });
  });

  it("asks for the unit before the coldest rain, and names the default", () => {
    expect(findField(OPTION.coldestRain).visible).toContainEqual({
      condition: "or",
      conditions: [
        { field: OPTION.coldestRainUnit, operator: "exists" },
        { field: OPTION.coldestRain, operator: "exists" },
      ],
    });
    const unit = findField(OPTION.coldestRainUnit);
    expect(form.computeHelper(unit)).toContain("23°F (-5°C)");
  });

  it("offers the coldest rain that the card accepts in one of the units", () => {
    const { selector } = findField(OPTION.coldestRain);
    if (!("number" in selector)) {
      throw new Error("Expected a number field");
    }
    const { min = 0, max = 0 } = selector.number;
    const read = (coldest_rain: number, coldest_rain_unit: string) =>
      parseConfig({ coldest_rain, coldest_rain_unit });

    expect(() => read(min, "F")).not.toThrow();
    expect(() => read(min, "C")).not.toThrow();
    expect(() => read(max, "F")).not.toThrow();
    expect(() => read(max + 1, "F")).toThrow("coldest_rain");
    expect(() => read(min - 1, "C")).toThrow("coldest_rain");
  });

  it("asks for a title only while the card shows one", () => {
    const { selector, visible } = findField(OPTION.title);

    expect(selector).toEqual({ text: {} });
    expect(visible).toEqual([
      { field: OPTION.showTitle, operator: "not_eq", value: false },
    ]);
  });

  it("accepts a small target, but not 0", () => {
    const { selector } = findField(OPTION.weeklyTarget);
    const smallest = "number" in selector && selector.number.min;

    expect(smallest).toBeGreaterThan(0);
    expect(smallest).toBeLessThanOrEqual(0.01);
  });

  it.each(["location_section", "sources_section", "updates_section"])(
    "keeps the %s closed until the user opens it",
    (name) => {
      const section = items.find((item) => item.name === name);

      expect(section).toMatchObject({ type: "expandable" });
      expect(section).not.toHaveProperty("expanded");
    },
  );

  it.each([OPTION.forecastSource, OPTION.pastSource, OPTION.snowSource])(
    "always shows %s, and explains its automatic choice",
    (name) => {
      const field = findField(name);

      expect(field.visible).toBeUndefined();
      expect(form.computeHelper(field)).toContain("Automatic: ");
    },
  );

  it("explains where the location comes from", () => {
    const section = items.find(({ name }) => name === "location_section");
    if (!section) {
      throw new Error("Found no section for the location");
    }

    expect(form.computeHelper(section)).toContain("home location");
    expect(form.computeHelper(findField(OPTION.showSnow))).toBeUndefined();
  });
});

describe("createStubConfig", () => {
  it("gives every list of a new card its default", () => {
    const stub = createStubConfig();

    expect(stub).toEqual({
      top_chart: "rain",
      units: "auto",
      forecast_source: "auto",
      past_source: "auto",
      snow_source: "auto",
    });
    expect(parseConfig({ type: TYPE, ...stub })).toEqual(
      parseConfig({ type: TYPE }),
    );
  });
});
