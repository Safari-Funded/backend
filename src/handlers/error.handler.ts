export class ApplicationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.name = "ApplicationError";
    Error.captureStackTrace(this, this.constructor);
  }
}
