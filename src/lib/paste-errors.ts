/** A failure with a message that is safe to show and the HTTP status it maps to. */
export class PasteServiceError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "PasteServiceError";
    this.status = status;
  }
}
