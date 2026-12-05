/**
 * Connection pool MySQL.
 * Pool dipakai bersama oleh semua request di satu server, dan setiap server EC2
 * punya pool sendiri yang terhubung ke database RDS yang sama.
 */
const mysql = require("mysql2/promise");
const config = require("./config");

function buildConnectionOptions(overrides = {}) {
  return {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: false,
    decimalNumbers: true,
    ...(config.db.ssl ? { ssl: "Amazon RDS" } : {}),
    ...overrides
  };
}

const pool = mysql.createPool({
  ...buildConnectionOptions(),
  connectionLimit: config.db.connectionLimit,
  waitForConnections: true,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  connectTimeout: 10000
});

// Semua waktu disimpan dalam UTC supaya konsisten di server mana pun (zona waktu EC2/RDS bisa berbeda).
// Frontend yang mengubahnya ke WIB saat ditampilkan.
pool.pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

/**
 * Menjalankan fungsi di dalam satu transaksi database.
 * Commit otomatis jika berhasil, rollback otomatis jika terjadi error.
 */
async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Abaikan error rollback, error aslinya yang lebih penting.
    }
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Menerjemahkan error koneksi yang umum terjadi menjadi petunjuk yang mudah dipahami.
 */
function explainDbError(error) {
  const message = String(error?.message || error);
  if (message.includes("caching_sha2_password")) {
    return "MySQL meminta autentikasi caching_sha2_password (default RDS MySQL 8.4). Set DB_SSL=true di .env.";
  }
  if (error?.code === "ER_ACCESS_DENIED_ERROR") return "Username atau password database salah (cek DB_USER dan DB_PASSWORD).";
  if (error?.code === "ENOTFOUND") return "Host database tidak ditemukan (cek DB_HOST, isi dengan endpoint RDS).";
  if (error?.code === "ETIMEDOUT" || error?.code === "ECONNREFUSED") {
    return "Tidak bisa terhubung ke database. Cek DB_HOST/DB_PORT dan Security Group RDS (port 3306 harus mengizinkan Security Group EC2).";
  }
  if (error?.code === "ER_BAD_DB_ERROR") return "Database belum dibuat. Jalankan: npm run db:init";
  if (error?.code === "ER_NO_SUCH_TABLE") return "Tabel belum dibuat. Jalankan: npm run db:init";
  return message;
}

module.exports = { pool, withTransaction, buildConnectionOptions, explainDbError };
