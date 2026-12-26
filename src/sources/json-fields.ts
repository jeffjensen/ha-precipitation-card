/**
 * Reads the fields of an answer from a weather service. A service can change
 * its answers at any time, so the card checks each field, and a missing one
 * stops the use of the answer.
 */

export type JsonObject = Readonly<Record<string, unknown>>;

export function asObject(value: unknown, name: string): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`The answer has no object ${name}.`);
  }
  return value as JsonObject;
}

export function readObject(source: JsonObject, name: string): JsonObject {
  return asObject(source[name], name);
}

export function readArray(
  source: JsonObject,
  name: string,
): readonly unknown[] {
  const value = source[name];
  if (!Array.isArray(value)) {
    throw new Error(`The answer has no list ${name}.`);
  }
  return value;
}

export function readString(source: JsonObject, name: string): string {
  const value = source[name];
  if (typeof value !== "string") {
    throw new Error(`The answer has no text ${name}.`);
  }
  return value;
}

/** Returns a number, or `null` for an amount that the service does not know. */
export function asAmount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
