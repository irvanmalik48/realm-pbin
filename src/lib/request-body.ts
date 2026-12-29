/** Thrown when a request body is larger than the caller accepts. */
export class BodyTooLargeError extends Error {}

/**
 * Reads a body up to maxBytes and stops there, so an oversized upload is never held in memory.
 * The result has the original content type and can be parsed like any other response.
 */
export async function readLimitedBody(
  request: Request,
  maxBytes: number,
): Promise<Response> {
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new BodyTooLargeError();
  }

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }

  return new Response(new Blob(chunks), {
    headers: { "Content-Type": request.headers.get("content-type") ?? "" },
  });
}

// realm-api accepts requests up to 10 MB
export const MAX_API_REQUEST_BYTES = 10_000_000;

/** Whether a request fits in what realm-api accepts, title and JSON escaping included. */
export function fitsApiRequest(payload: object): boolean {
  return Buffer.byteLength(JSON.stringify(payload)) <= MAX_API_REQUEST_BYTES;
}

/** Whether a browser sent this request on behalf of another website. */
export function isCrossSite(request: Request): boolean {
  return request.headers.get("sec-fetch-site") === "cross-site";
}
