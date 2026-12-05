/**
 * Membuat database, tabel, dan data awal dari folder database/.
 * Dipakai oleh scripts/init-db.js (npm run db:init) dan oleh test otomatis.
 */
const fs = require("node:fs/promises");
const path = require("node:path");
const mysql = require("mysql2/promise");
const { buildConnectionOptions } = require("./db");

const DATABASE_DIR = path.resolve(__dirname, "..", "database");
const TABLES_IN_DROP_ORDER = ["order_items", "orders", "product_categories", "newsletter_subscribers", "products"];

function assertSafeIdentifier(name) {
  if (!/^[A-Za-z0-9_]{1,64}$/.test(name)) {
    throw new Error(`Nama database "${name}" tidak valid. Gunakan huruf, angka, dan underscore saja.`);
  }
}

async function setupDatabase({ database, reset = false, seed = true, log = () => {} }) {
  assertSafeIdentifier(database);

  const connection = await mysql.createConnection(
    buildConnectionOptions({ database: undefined, multipleStatements: true })
  );

  try {
    await connection.query("SET time_zone = '+00:00'");
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${database}\``);
    log(`Database "${database}" siap.`);

    if (reset) {
      await connection.query("SET FOREIGN_KEY_CHECKS = 0");
      for (const table of TABLES_IN_DROP_ORDER) {
        await connection.query(`DROP TABLE IF EXISTS \`${table}\``);
      }
      await connection.query("SET FOREIGN_KEY_CHECKS = 1");
      log("Semua tabel lama dihapus (reset).");
    }

    const schema = await fs.readFile(path.join(DATABASE_DIR, "schema.sql"), "utf8");
    await connection.query(schema);
    log("Struktur tabel dibuat/diperbarui (schema.sql).");

    if (seed) {
      const seedSql = await fs.readFile(path.join(DATABASE_DIR, "seed.sql"), "utf8");
      await connection.query(seedSql);
      const [[{ total }]] = await connection.query("SELECT COUNT(*) AS total FROM products");
      log(`Data awal dimasukkan (seed.sql). Jumlah produk: ${total}.`);
    }
  } finally {
    await connection.end();
  }
}

module.exports = { setupDatabase };
