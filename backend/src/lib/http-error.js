/**
 * Error dengan status HTTP dan kode yang bisa dibaca frontend.
 * Contoh: throw new HttpError(400, "VALIDATION_ERROR", "Data tidak valid.", { fields })
 */
class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

module.exports = HttpError;
