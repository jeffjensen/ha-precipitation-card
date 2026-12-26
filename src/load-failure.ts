/**
 * Tells the user why the card could not load the weather. Only Open-Meteo can
 * cause that, because the card shows its weather without the other services.
 */
import { TEXT } from "./constants";
import { RequestError } from "./sources/json-request";
import { UnknownTimeZoneError } from "./sources/open-meteo";

const FIRST_ERROR_STATUS = 400;

/**
 * Describes the cause of a failure. The console has the error itself, and no
 * text names the place.
 */
export function describeLoadFailure(error: unknown): string {
  const { loadFailure } = TEXT;
  if (error instanceof UnknownTimeZoneError) {
    return loadFailure.unknownTimeZone;
  }
  if (!(error instanceof RequestError)) {
    return loadFailure.unusable;
  }
  const { status } = error;
  if (status === null) {
    // A browser in a network without the internet calls itself online too.
    return navigator.onLine ? loadFailure.noAnswer : loadFailure.offline;
  }
  return status >= FIRST_ERROR_STATUS
    ? loadFailure.refused(status)
    : loadFailure.unusable;
}
