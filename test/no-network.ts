/**
 * Runs before each test file: makes a test fail when it asks a real weather
 * service, because the answer changes every hour.
 */
import { afterEach, beforeEach, expect, vi } from "vitest";

let requests: string[] = [];

beforeEach(() => {
  requests = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((request) => {
    const url = request instanceof Request ? request.url : String(request);
    requests.push(url);
    throw new Error(`A test must not use the network: ${url}`);
  });
});

// The card catches the error above, as it does when a service is down.
afterEach(() => {
  expect(requests, "requests to a real service").toEqual([]);
});
