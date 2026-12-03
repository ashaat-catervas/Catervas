/** An error with a message fit to show a person, and the HTTP status to send with it. */
export class CatervasError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
