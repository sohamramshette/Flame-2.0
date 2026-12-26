export class AppError extends Error {
  constructor(message, statusCode = 500, code = "INTERNAL_ERROR") {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class FetchError extends AppError {
  constructor(code, message, statusCode = 502) {
    super(message, statusCode, code);
    this.name = "FetchError";
  }
}
