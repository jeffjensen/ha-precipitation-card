/**
 * Tells what the snow of a day would be as rain, and its rain as snow.
 */
import type { Amounts, DayPrecipitation } from "./precipitation";
import { rainSnowCm, snowWaterMm } from "./rain-snow-split";

/** Adds up both parts of a day, or returns `null` when a part is unknown. */
function sumParts(
  { observed, expected, hasGap }: DayPrecipitation,
  convert: (amounts: Amounts) => number | null,
): number | null {
  if (hasGap) {
    return null;
  }
  let sum = 0;
  for (const amounts of [observed, expected]) {
    const converted = amounts ? convert(amounts) : 0;
    if (converted === null) {
      return null;
    }
    sum += converted;
  }
  return sum;
}

/** The rain is a sum of decimal amounts, so it can be this far from the water. */
const ROUNDING_ERROR_MM = 1e-6;

function meltSnow({ waterMm, rainMm, snowCm }: Amounts): number | null {
  if (snowCm === null) {
    return null;
  }
  // The water that is not rain, so that both add up to the water of the day. A
  // station can miss all of the snow on a day that is too cold for rain.
  const meltedMm = waterMm === null || rainMm === null ? 0 : waterMm - rainMm;
  // A station can report snow where the weather service has no water.
  return meltedMm > ROUNDING_ERROR_MM ? meltedMm : snowWaterMm(snowCm);
}

/** Returns the depth of the rain that the snow of a day would be. */
export function snowAsRainMm(day: DayPrecipitation): number | null {
  return sumParts(day, meltSnow);
}

/** Returns the depth of the snow that the rain of a day would usually be. */
export function rainAsSnowCm(day: DayPrecipitation): number | null {
  return sumParts(day, ({ rainMm }) =>
    rainMm === null ? null : rainSnowCm(rainMm),
  );
}
