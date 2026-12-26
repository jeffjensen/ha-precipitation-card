/**
 * Answers for the tests of the weather sources, in place of the network.
 */
import { type Mock, afterEach, vi } from "vitest";

type FetchMock = Mock<(url: URL, options: RequestInit) => Promise<Response>>;

/** Answers each request by its address. */
export function answerRequests(
  answer: (url: URL, options: RequestInit) => Response | Promise<Response>,
): FetchMock {
  const fetchMock: FetchMock = vi.fn(async (url, options) =>
    answer(url, options),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status });
}

/** The addresses of the requests, in the order of the calls. */
export function requestedUrls(fetchMock: FetchMock): URL[] {
  return fetchMock.mock.calls.map(([url]) => url);
}

/** Removes the answers after each test. */
export function useAnswers(): void {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
}

/** Buffalo's public airport. */
export const BUFFALO = { latitude: 42.94, longitude: -78.73 };
