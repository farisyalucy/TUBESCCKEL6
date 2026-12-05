/**
 * Validasi input dari pengunjung. Semua data dari browser dianggap tidak terpercaya,
 * jadi dicek ulang di server walaupun frontend sudah memvalidasi.
 */
const HttpError = require("./http-error");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^(\+62|62|0)8\d{7,12}$/;
const PRODUCT_ID_PATTERN = /^[a-z0-9-]{1,40}$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

const MAX_ORDER_LINES = 30;
const MAX_QTY_PER_LINE = 99;

function cleanText(value) {
  if (typeof value !== "string") return "";
  // Rapikan spasi dan buang karakter kontrol, tapi pertahankan baris baru untuk alamat.
  return value
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function normalizeEmail(value) {
  return cleanText(value).toLowerCase();
}

function isValidEmail(email) {
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

function normalizePhone(value) {
  return cleanText(value).replace(/[\s.()-]/g, "");
}

function validationError(fields) {
  return new HttpError(400, "VALIDATION_ERROR", "Ada data yang belum benar. Cek lagi, ya.", { fields });
}

function validateNewsletter(body) {
  const email = normalizeEmail(body?.email);
  if (!isValidEmail(email)) {
    throw validationError({ email: "Masukkan alamat email yang valid." });
  }
  return { email };
}

function validateOrder(body) {
  const fields = {};
  const customer = body && typeof body.customer === "object" && body.customer !== null ? body.customer : {};

  const name = cleanText(customer.name).replace(/\n/g, " ");
  if (name.length < 2 || name.length > 100) fields.name = "Nama wajib diisi (2-100 karakter).";

  const phone = normalizePhone(customer.phone);
  if (!PHONE_PATTERN.test(phone)) fields.phone = "Nomor HP tidak valid. Contoh: 081234567890.";

  const emailRaw = normalizeEmail(customer.email);
  const email = emailRaw === "" ? null : emailRaw;
  if (email !== null && !isValidEmail(email)) fields.email = "Format email tidak valid.";

  const address = cleanText(customer.address);
  if (address.length < 10 || address.length > 500) {
    fields.address = "Alamat wajib diisi lengkap (10-500 karakter).";
  }

  const notesRaw = cleanText(customer.notes);
  const notes = notesRaw === "" ? null : notesRaw;
  if (notes !== null && notes.length > 300) fields.notes = "Catatan maksimal 300 karakter.";

  const items = Array.isArray(body?.items) ? body.items : null;
  const merged = new Map();
  if (!items || items.length === 0) {
    fields.items = "Keranjang masih kosong.";
  } else if (items.length > MAX_ORDER_LINES) {
    fields.items = `Maksimal ${MAX_ORDER_LINES} jenis produk per pesanan.`;
  } else {
    for (const item of items) {
      const productId = typeof item?.productId === "string" ? item.productId.trim() : "";
      const quantity = item?.quantity;
      if (!PRODUCT_ID_PATTERN.test(productId) || !Number.isInteger(quantity) || quantity < 1) {
        fields.items = "Isi keranjang tidak valid.";
        break;
      }
      merged.set(productId, (merged.get(productId) || 0) + quantity);
    }
    for (const quantity of merged.values()) {
      if (quantity > MAX_QTY_PER_LINE) {
        fields.items = `Maksimal ${MAX_QTY_PER_LINE} pcs per produk.`;
        break;
      }
    }
  }

  if (Object.keys(fields).length > 0) throw validationError(fields);

  return {
    customer: { name, phone, email, address, notes },
    items: [...merged.entries()].map(([productId, quantity]) => ({ productId, quantity }))
  };
}

function validateIdempotencyKey(value) {
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || !IDEMPOTENCY_KEY_PATTERN.test(value)) {
    throw new HttpError(400, "INVALID_IDEMPOTENCY_KEY", "Header Idempotency-Key tidak valid.");
  }
  return value;
}

module.exports = {
  validateNewsletter,
  validateOrder,
  validateIdempotencyKey,
  PRODUCT_ID_PATTERN
};
