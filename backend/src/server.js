/**
 * Titik masuk aplikasi: menyalakan HTTP server dan mematikannya dengan rapi.
 * Jalankan dengan: npm start
 */
const config = require("./config");
const { pool, explainDbError } = require("./db");
const { createApp } = require("./app");

const app = createApp();

const server = app.listen(config.port, config.host, () => {
  console.log(`Pawtopia backend berjalan di http://${config.host}:${config.port}`);
  console.log(`Server: ${config.serverName} | Database: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
  console.log(`Frontend: ${config.staticDir || "(tidak disajikan, mode API saja)"}`);

  pool
    .query("SELECT 1")
    .then(() => console.log("Koneksi database OK."))
    .catch((error) => console.error(`Peringatan: database belum bisa dihubungi. ${explainDbError(error)}`));
});

// Sedikit lebih lama dari idle timeout default ALB (60 detik) supaya koneksi tidak diputus sepihak.
server.keepAliveTimeout = 65 * 1000;
server.headersTimeout = 66 * 1000;

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} diterima, menutup server...`);

  server.close(async () => {
    await pool.end().catch(() => {});
    console.log("Server berhenti dengan rapi.");
    process.exit(0);
  });

  // Paksa berhenti jika masih ada koneksi yang menggantung.
  setTimeout(() => process.exit(1), 10 * 1000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
