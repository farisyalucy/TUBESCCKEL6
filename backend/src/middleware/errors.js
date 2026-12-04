/**
 * Penanganan error terpusat. Semua error API dibalas dalam format JSON yang sama:
 * { "error": { "code": "...", "message": "...", "details": {...} } }
 */
const config = require("../config");
const HttpError = require("../lib/http-error");
const { explainDbError } = require("../db");

const DATABASE_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "PROTOCOL_CONNECTION_LOST",
  "ER_ACCESS_DENIED_ERROR",
  "ER_BAD_DB_ERROR",
  "ER_NO_SUCH_TABLE",
  "ER_CON_COUNT_ERROR"
]);

function apiNotFound(req, res, next) {
  next(new HttpError(404, "NOT_FOUND", `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`));
}

// Express mengenali error handler dari jumlah parameternya (4), jadi `next` wajib ada.
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "Terjadi kesalahan di server. Coba lagi sebentar lagi.";
  let details;

  if (error instanceof HttpError) {
    ({ status, code, message, details } = error);
  } else if (error.type === "entity.parse.failed") {
    status = 400;
    code = "INVALID_JSON";
    message = "Format data (JSON) tidak valid.";
  } else if (error.type === "entity.too.large") {
    status = 413;
    code = "PAYLOAD_TOO_LARGE";
    message = "Data yang dikirim terlalu besar.";
  } else if (DATABASE_ERROR_CODES.has(error.code)) {
    status = 503;
    code = "DATABASE_UNAVAILABLE";
    message = "Database sedang tidak bisa dihubungi. Coba lagi sebentar lagi.";
  }

  if (status === 503) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> 503: ${explainDbError(error)}`);
  } else if (status >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${status}`, error);
  }

  const body = { error: { code, message } };
  if (details !== undefined) body.error.details = details;
  if (status === 500 && config.env !== "production") body.error.debug = error.message;

  res.status(status).json(body);
}

module.exports = { apiNotFound, errorHandler };
