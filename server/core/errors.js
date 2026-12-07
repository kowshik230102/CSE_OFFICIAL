'use strict';

class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const badRequest = (message, details) => new AppError(400, 'BAD_REQUEST', message, details);
const unauthorized = (message = 'Please sign in.') => new AppError(401, 'UNAUTHORIZED', message);
const forbidden = (message = 'You do not have permission to perform this action.') => new AppError(403, 'FORBIDDEN', message);
const notFound = (what = 'Record') => new AppError(404, 'NOT_FOUND', `${what} was not found.`);
const conflict = (message, details) => new AppError(409, 'CONFLICT', message, details);
const staleVersion = () => new AppError(409, 'STALE_VERSION', 'This record was changed by someone else. Reload it and try again.');
const tooMany = (message) => new AppError(429, 'RATE_LIMITED', message);
/** An outside service (e.g. the official website) failed; the message is meant for the Admin. */
const upstream = (message) => new AppError(502, 'UPSTREAM_FAILED', message);

/** Wrap async route handlers so rejections reach the error middleware. */
const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function errorHandler(err, req, res, _next) {
  if (err && err.type === 'entity.too.large') err = new AppError(413, 'TOO_LARGE', 'The request is too large.');
  if (err && err.code === 'LIMIT_FILE_SIZE') err = new AppError(413, 'FILE_TOO_LARGE', 'The file exceeds the maximum allowed size.');
  if (err && err.name === 'MulterError') err = new AppError(400, 'UPLOAD_ERROR', err.message);
  if (err && typeof err.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT')) {
    err = new AppError(409, 'CONSTRAINT', friendlyConstraint(err.message));
  }
  const status = err instanceof AppError ? err.status : (err.status && err.status < 600 ? err.status : 500);
  // AppError messages are written for people; other errors may expose internals and stay hidden.
  const hide = status >= 500 && !(err instanceof AppError);
  if (hide) {
    console.error('[error]', req.method, req.originalUrl, err);
    try { require('./jobs').recordFailure('http', err, { url: req.originalUrl, method: req.method }); } catch { /* ignore */ }
  } else if (status >= 500) {
    // A handled failure of an outside service; the service has already recorded it and told the Admins.
    console.warn('[warn]', req.method, req.originalUrl, err.message);
  }
  res.status(status).json({
    error: {
      code: err.code && typeof err.code === 'string' ? err.code : 'INTERNAL',
      message: hide ? 'An unexpected error occurred. It has been logged for the administrator.' : err.message,
      details: hide ? undefined : err.details,
    },
  });
}

function friendlyConstraint(msg) {
  if (/UNIQUE constraint failed: students.roll_no/.test(msg)) return 'A student with this roll number already exists.';
  if (/UNIQUE constraint failed: students.registration_no/.test(msg)) return 'A student with this registration number already exists.';
  if (/UNIQUE constraint failed: users.username/.test(msg)) return 'An account with this username already exists.';
  if (/UNIQUE constraint failed: academic_sessions/.test(msg)) return 'This academic session already exists.';
  if (/UNIQUE constraint failed: attendance_records/.test(msg)) return 'Attendance for this student and date already exists.';
  if (/UNIQUE/.test(msg)) return 'A duplicate record already exists.';
  if (/FOREIGN KEY/.test(msg)) return 'This record is referenced by other records or refers to a missing record.';
  if (/CHECK constraint/.test(msg)) return 'A value is outside the allowed range.';
  return 'The operation conflicts with existing data.';
}

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, staleVersion, tooMany, upstream, ah, errorHandler };
