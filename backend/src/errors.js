export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (what) => new HttpError(404, 'not_found', `${what} not found`);

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const INVALID_TEXT = '22021';

function fromDatabaseError(error) {
  if (error.code === UNIQUE_VIOLATION) {
    return new HttpError(409, 'conflict', 'That ID is already in use');
  }
  if (error.code === FOREIGN_KEY_VIOLATION) {
    return new HttpError(400, 'invalid_reference', 'The selected route does not exist');
  }
  if (error.code === INVALID_TEXT) {
    return new HttpError(400, 'invalid_text', 'The text contains a character that cannot be stored');
  }
  return null;
}

export function toHttpError(error) {
  if (error instanceof HttpError) return error;
  const mapped = fromDatabaseError(error);
  if (mapped) return mapped;
  // body-parser and express errors carry a 4xx status and are safe to expose.
  if (error.status >= 400 && error.status < 500) {
    return new HttpError(error.status, 'bad_request', 'The request could not be read');
  }
  return new HttpError(500, 'internal_error', 'Something went wrong on the server');
}
