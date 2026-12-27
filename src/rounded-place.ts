/**
 * Rounds a place, so that the weather services do not learn the exact location.
 */
import type { Coordinates } from "./config";

/** Two decimals are about 1 km, which is finer than the data. */
export const PLACE_DECIMALS = 2;

function round(degrees: number): number {
  return Number(degrees.toFixed(PLACE_DECIMALS));
}

export function roundPlace({ latitude, longitude }: Coordinates): Coordinates {
  return { latitude: round(latitude), longitude: round(longitude) };
}
