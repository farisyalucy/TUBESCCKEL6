#!/usr/bin/env node
/**
 * Inisialisasi database Pawtopia.
 *
 *   npm run db:init    -> buat database + tabel + data awal (aman diulang)
 *   npm run db:reset   -> HAPUS semua tabel lalu buat ulang (semua pesanan hilang)
 *
 * Cukup dijalankan SEKALI dari salah satu server, karena semua server memakai database yang sama.
 */
const config = require("../src/config");
const { pool, explainDbError } = require("../src/db");
const { setupDatabase } = require("../src/db-setup");

async function main() {
  const args = new Set(process.argv.slice(2));
  const reset = args.has("--reset");

  if (reset && config.env === "production" && !args.has("--force")) {
    console.error("Menolak reset di NODE_ENV=production. Tambahkan --force jika benar-benar yakin.");
    process.exitCode = 1;
    return;
  }

  console.log(`Menghubungkan ke MySQL ${config.db.host}:${config.db.port} sebagai "${config.db.user}"...`);
  await setupDatabase({
    database: config.db.database,
    reset,
    seed: !args.has("--no-seed"),
    log: (message) => console.log(`- ${message}`)
  });
  console.log("Selesai.");
}

main()
  .catch((error) => {
    console.error(`Gagal inisialisasi database: ${explainDbError(error)}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
