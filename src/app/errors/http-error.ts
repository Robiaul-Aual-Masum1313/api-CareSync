// Only explicit, client-safe errors may pass through the HTTP boundary.
export class HttpError extends Error {
  constructor(readonly status: number, message = "") {
    super(message);
  }
}
