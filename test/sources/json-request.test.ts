/**
 * Tests the requests to the weather services, and what happens without a usable
 * answer.
 */
import { describe, expect, it, vi } from "vitest";

import { RequestError, requestJson } from "../../src/sources/json-request";
import { answerRequests, breakOff, json, useAnswers } from "./answers";

const URL_WITH_PLACE = new URL("https://weather.example/data?latitude=42.94");

useAnswers();

async function failureOf(request: Promise<unknown>): Promise<RequestError> {
  const error = await request.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof RequestError)) {
    throw new Error("The request did not fail as expected.");
  }
  return error;
}

describe("requestJson", () => {
  it("returns the answer, and sends no header of its own", async () => {
    const fetchMock = answerRequests(() => json({ rain: 1 }));

    await expect(requestJson(URL_WITH_PLACE, 1000)).resolves.toEqual({
      rain: 1,
    });
    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(URL_WITH_PLACE);
    expect(Object.keys(options ?? {})).toEqual(["signal", "cache"]);
    expect(options?.cache).toBe("default");
  });

  it("asks the service again when an earlier answer is not enough", async () => {
    const fetchMock = answerRequests(() => json({ rain: 1 }));

    await requestJson(URL_WITH_PLACE, 1000, "no-cache");

    const [, options] = fetchMock.mock.calls[0] ?? [];
    expect(options?.cache).toBe("no-cache");
  });

  it("works in a browser without AbortSignal.timeout", async () => {
    vi.stubGlobal("AbortSignal", {});
    answerRequests(() => json({ rain: 1 }));

    await expect(requestJson(URL_WITH_PLACE, 1000)).resolves.toEqual({
      rain: 1,
    });
  });

  it("names the service but not the place when no answer comes", async () => {
    const cause = new TypeError("Failed to fetch");
    answerRequests(() => Promise.reject(cause));

    const error = await failureOf(requestJson(URL_WITH_PLACE, 1000));
    expect(error.message).toBe("weather.example did not answer.");
    expect(error.status).toBeNull();
    expect(error.cause).toBe(cause);
  });

  it("stops waiting after the timeout", async () => {
    answerRequests(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new Error("Stopped"));
          });
        }),
    );

    const error = await failureOf(requestJson(URL_WITH_PLACE, 10));
    expect(error.status).toBeNull();
  });

  it("waits for a slow answer until the timeout", async () => {
    answerRequests(
      (_url, { signal }) =>
        new Promise((resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new Error("Stopped"));
          });
          setTimeout(() => {
            resolve(json({ rain: 1 }));
          }, 50);
        }),
    );

    await expect(requestJson(URL_WITH_PLACE, 5000)).resolves.toEqual({
      rain: 1,
    });
  });

  it("reports the status of an error", async () => {
    answerRequests(() => json({ detail: "none" }, 503));

    const error = await failureOf(requestJson(URL_WITH_PLACE, 1000));
    expect(error.message).toBe("weather.example answered with the error 503.");
    expect(error.status).toBe(503);
  });

  it("reports the status of an error that breaks off", async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.error(new TypeError("terminated"));
      },
    });
    answerRequests(() => new Response(body, { status: 503 }));

    const error = await failureOf(requestJson(URL_WITH_PLACE, 1000));
    expect(error.message).toBe("weather.example answered with the error 503.");
    expect(error.status).toBe(503);
  });

  it("ends an error answer that nobody reads", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({ cancel });
    answerRequests(() => new Response(body, { status: 503 }));

    const error = await failureOf(requestJson(URL_WITH_PLACE, 1000));
    expect(error.status).toBe(503);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("reports the status of an answer that breaks off", async () => {
    answerRequests(() => breakOff('{"rain":'));

    const error = await failureOf(requestJson(URL_WITH_PLACE, 1000));
    expect(error.message).toBe("weather.example did not finish its answer.");
    expect(error.status).toBe(200);
    expect(error.cause).toBeInstanceOf(Error);
  });

  it("reports no status when the answer does not end in time", async () => {
    answerRequests((_url, { signal }) => {
      const body = new ReadableStream({
        start(controller) {
          signal?.addEventListener("abort", () => {
            controller.error(new Error("Stopped"));
          });
        },
      });
      return new Response(body);
    });

    const error = await failureOf(requestJson(URL_WITH_PLACE, 10));
    expect(error.message).toBe("weather.example did not finish its answer.");
    expect(error.status).toBeNull();
  });

  it("reports an answer that is not JSON", async () => {
    answerRequests(() => new Response("<html>"));

    const error = await failureOf(requestJson(URL_WITH_PLACE, 1000));
    expect(error.message).toBe("weather.example did not answer with JSON.");
    expect(error.status).toBe(200);
  });
});
