/**
 * Asks a weather service for data. The browser sends the request, so it can
 * have no header of its own: the services accept only simple requests.
 */

/** A request that got no usable answer. */
export class RequestError extends Error {
  override readonly name = "RequestError";

  /**
   * @param status the HTTP status, or `null` when no answer came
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
 * Loads JSON.
 *
 * @param timeoutMs how long to wait for the whole answer
 * @throws RequestError when no answer comes, or when it is an error
 */
export async function requestJson(
  url: URL,
  timeoutMs: number,
): Promise<unknown> {
  // Without the query, because the address can have the user's location.
  const service = url.host;
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    // The text of an error can break off, and nobody needs it.
    text = response.ok ? await response.text() : "";
  } catch (error) {
    throw new RequestError(`${service} did not answer.`, null, {
      cause: error,
    });
  }
  const { ok, status } = response;
  if (!ok) {
    // This frees the connection. It fails when the answer already broke off.
    response.body?.cancel().catch(() => undefined);
    const message = `${service} answered with the error ${String(status)}.`;
    throw new RequestError(message, status);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new RequestError(`${service} did not answer with JSON.`, status, {
      cause: error,
    });
  }
}
