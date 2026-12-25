/**
 * Tests the round numbers of the chart's axis.
 */
import { describe, expect, it } from "vitest";

import { createAxisScale } from "../src/axis-scale";

describe("createAxisScale", () => {
  it.each([
    [0.5, [0, 0.25, 0.5]],
    [1.1, [0, 0.5, 1, 1.5]],
    [2, [0, 1, 2]],
    [2.1, [0, 1, 2, 3]],
    [5.1, [0, 2, 4, 6]],
    [7, [0, 2.5, 5, 7.5]],
    [16, [0, 10, 20]],
    [130, [0, 50, 100, 150]],
  ])("reaches %f with the values %j", (largest, values) => {
    expect(createAxisScale(largest, 0.1).values).toEqual(values);
  });

  it("does not let a trace fill the chart", () => {
    const scale = createAxisScale(0.02, 0.5);

    expect(scale.values).toEqual([0, 0.25, 0.5]);
    expect(scale.percentOf(0.02)).toBeCloseTo(4);
  });

  it("has values when nothing fell", () => {
    expect(createAxisScale(0, 10).values).toEqual([0, 5, 10]);
  });

  it("turns an amount into a part of the axis", () => {
    const scale = createAxisScale(7, 1);

    expect(scale.percentOf(0)).toBe(0);
    expect(scale.percentOf(3.75)).toBeCloseTo(50);
    expect(scale.percentOf(7.5)).toBeCloseTo(100);
  });
});
