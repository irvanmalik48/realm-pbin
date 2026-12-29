/**
 * A failure with a message that is safe to show, the HTTP status it maps to and, for limits,
 * the seconds to wait.
 */
export class PasteServiceError extends Error {
  readonly status: number;
  readonly retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = "PasteServiceError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function retryAfterHeader(
  err: PasteServiceError,
): Record<string, string> {
  return err.retryAfter ? { "Retry-After": String(err.retryAfter) } : {};
}
