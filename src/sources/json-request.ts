/**
 * Asks a weather service for data. The browser sends the request, so it can
 * have no header of its own: the services accept only simple requests.
 */

/** A request that got no usable answer. */
export class RequestError extends Error {
  override readonly name = "RequestError";

  /**
   * @param status the HTTP status, or `null` when no answer came in time
   */
  constructor(
    message: string,
    readonly status: number | null,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/**
 * Returns a signal that ends a request after some time. Safari 15 and Chrome 102
 * have no `AbortSignal.timeout`, and Home Assistant still supports them.
 */
function abortAfter(timeoutMs: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => {
    controller.abort(new DOMException("The wait was too long", "TimeoutError"));
  }, timeoutMs);
  return controller.signal;
}

/**
 * Loads JSON.
 *
 * @param timeoutMs how long to wait for the whole answer
 * @param cache whether an earlier answer that the browser still has is enough
 * @throws RequestError when no answer comes, or when it is an error
 */
export async function requestJson(
  url: URL,
  timeoutMs: number,
  cache: RequestCache = "default",
): Promise<unknown> {
  // Without the query, because the address can have the user's location.
  const service = url.host;
  const signal = abortAfter(timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, { signal, cache });
  } catch (error) {
    throw new RequestError(`${service} did not answer.`, null, {
      cause: error,
    });
  }
  const { ok, status } = response;
  if (!ok) {
    // Nobody needs the text of an error, and it can break off. This frees the
    // connection, and fails when the answer already broke off.
    response.body?.cancel().catch(() => undefined);
    const message = `${service} answered with the error ${String(status)}.`;
    throw new RequestError(message, status);
  }
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    // A service can fail after it sent the status, and then breaks off.
    const statusInTime = signal.aborted ? null : status;
    const message = `${service} did not finish its answer.`;
    throw new RequestError(message, statusInTime, { cause: error });
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new RequestError(`${service} did not answer with JSON.`, status, {
      cause: error,
    });
  }
}
