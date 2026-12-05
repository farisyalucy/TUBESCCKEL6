/**
 * Konfigurasi aplikasi dibaca dari environment variable (file .env).
 * Semua nilai yang berbeda antar lingkungan (lokal, EC2, RDS) diatur di sini,
 * jadi kode lain tidak perlu membaca process.env secara langsung.
 */
const os = require("node:os");
const path = require("node:path");

require("dotenv").config({ path: path.resolve(__dirname, "..", ".env"), quiet: true });

function readString(name, fallback) {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? fallback : value.trim();
}

function readInt(name, fallback, { min = 0 } = {}) {
  const raw = readString(name, undefined);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`Environment variable ${name} harus bilangan bulat >= ${min}, sekarang "${raw}".`);
  }
  return value;
}

function readBool(name, fallback) {
  const raw = readString(name, undefined);
  if (raw === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

const config = {
  env: readString("NODE_ENV", "development"),
  port: readInt("PORT", 3000, { min: 1 }),
  host: readString("HOST", "0.0.0.0"),

  // Nama server yang ditampilkan di header X-Served-By dan /api/health.
  // Di EC2 defaultnya hostname instance (contoh: ip-172-31-10-20), jadi tiap server terlihat berbeda.
  serverName: readString("SERVER_NAME", os.hostname()),

  // Proxy yang dipercaya untuk membaca IP asli pengunjung (ALB dan Nginx ada di jaringan privat).
  trustProxy: readString("TRUST_PROXY", "loopback, uniquelocal"),

  // Folder frontend yang ikut disajikan oleh Express. Kosongkan STATIC_DIR=none untuk mode API saja.
  staticDir: readString("STATIC_DIR", path.resolve(__dirname, "..", "..", "pawtopia-petshop")),

  // Isi jika frontend di-hosting di domain lain (contoh: S3). Pisahkan dengan koma.
  corsOrigins: readString("CORS_ORIGINS", "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  db: {
    host: readString("DB_HOST", "127.0.0.1"),
    port: readInt("DB_PORT", 3306, { min: 1 }),
    user: readString("DB_USER", "pawtopia"),
    password: readString("DB_PASSWORD", ""),
    database: readString("DB_NAME", "pawtopia"),
    connectionLimit: readInt("DB_CONNECTION_LIMIT", 10, { min: 1 }),
    // true = koneksi ke RDS memakai TLS dengan sertifikat CA resmi Amazon RDS.
    ssl: readBool("DB_SSL", false)
  },

  shop: {
    freeShippingMin: readInt("FREE_SHIPPING_MIN", 150000),
    shippingFee: readInt("SHIPPING_FEE", 15000)
  },

  rateLimit: {
    windowMinutes: readInt("RATE_LIMIT_WINDOW_MINUTES", 15, { min: 1 }),
    maxWrites: readInt("RATE_LIMIT_MAX_WRITES", 30, { min: 1 })
  }
};

if (config.staticDir.toLowerCase() === "none") config.staticDir = null;

module.exports = config;
