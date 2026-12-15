// API errors: message is English; `code` (+ `params`) lets the web client show its own translated text.
export class HttpError extends Error {
  status: number; code: string; params?: Record<string, string | number>;
  constructor(status: number, code: string, message: string, params?: Record<string, string | number>) {
    super(message); this.status = status; this.code = code; this.params = params;
  }
}
export const httpError = (status: number, code: string, message: string, params?: Record<string, string | number>) => new HttpError(status, code, message, params);
