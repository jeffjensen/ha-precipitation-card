/**
 * Writes the summary for watering: the water of the past week and the coming
 * days, and whether it is enough.
 */
import { TEXT } from "./constants";
import type { AmountFormat } from "./units";
import {
  type TargetComparison,
  type WaterSum,
  type Watering,
  compareWithTarget,
} from "./watering";

export interface WateringFact {
  readonly name: string;
  readonly value: string;
}

export interface WateringSummary {
  readonly verdict: string;
  readonly facts: readonly WateringFact[];
}

function writeVerdict(
  comparison: TargetComparison,
  unknownDays: number,
  format: AmountFormat,
  isLoading: boolean,
): string {
  switch (comparison.result) {
    case "reached":
      return TEXT.targetReached;
    case "reachedByForecast":
      return TEXT.targetReachedByForecast;
    case "short":
      return TEXT.targetShort(format.withUnit(comparison.missingMm));
    case "unknown":
      return isLoading ? TEXT.loadingNew : TEXT.targetUnknown(unknownDays);
  }
}

function writeSum({ waterMm, unknownDays }: WaterSum, format: AmountFormat) {
  const amount = format.withUnit(waterMm);
  return unknownDays > 0 ? TEXT.atLeast(amount) : amount;
}

/**
 * Writes the summary.
 *
 * @param format writes amounts of water
 * @param unreportedSince names the hours of earlier days without a report
 * @param isLoading whether the unknown water is on its way
 */
export function summarizeWatering(
  watering: Watering,
  targetMm: number,
  format: AmountFormat,
  unreportedSince: string,
  isLoading = false,
): WateringSummary {
  const { past, unreported, expected, unknownDays } = watering;
  // The verdict must agree with the rounded numbers below it.
  const round = (sum: WaterSum): WaterSum => ({
    ...sum,
    waterMm: format.round(sum.waterMm),
  });
  // Every week would reach a tiny target that rounds to 0.
  const comparedTargetMm = format.round(targetMm) || targetMm;
  const comparison = compareWithTarget(
    {
      past: round(past),
      unreported: unreported && round(unreported),
      expected: round(expected),
      unknownDays,
    },
    comparedTargetMm,
  );
  const unreportedFacts: readonly WateringFact[] = unreported
    ? [
        {
          name: unreportedSince,
          value: TEXT.forecast(writeSum(unreported, format)),
        },
      ]
    : [];
  return {
    verdict: writeVerdict(comparison, unknownDays, format, isLoading),
    facts: [
      { name: TEXT.lastDays, value: writeSum(past, format) },
      ...unreportedFacts,
      { name: TEXT.nextDays, value: writeSum(expected, format) },
      { name: TEXT.weeklyTarget, value: format.withUnit(targetMm) },
    ],
  };
}
