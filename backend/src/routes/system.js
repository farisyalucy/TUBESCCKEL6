/**
 * Endpoint sistem:
 * GET /api/health -> dipakai Load Balancer untuk cek apakah server ini sehat.
 *                    200 jika aplikasi dan database normal, 503 jika database tidak bisa dihubungi.
 * GET /api/config -> pengaturan toko yang dibutuhkan frontend (batas gratis ongkir, tarif ongkir).
 */
const express = require("express");
const config = require("../config");
const { pool } = require("../db");

const router = express.Router();

const HEALTH_DB_TIMEOUT_MS = 3000;

async function pingDatabase() {
  const started = Date.now();
  let timer;
  try {
    await Promise.race([
      pool.query("SELECT 1"),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), HEALTH_DB_TIMEOUT_MS);
      })
    ]);
    return { status: "up", latencyMs: Date.now() - started };
  } catch {
    return { status: "down", latencyMs: null };
  } finally {
    clearTimeout(timer);
  }
}

router.get("/health", async (req, res) => {
  const database = await pingDatabase();
  const healthy = database.status === "up";

  res.set("Cache-Control", "no-store");
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    server: config.serverName,
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

router.get("/config", (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.json({
    data: {
      currency: "IDR",
      freeShippingMin: config.shop.freeShippingMin,
      shippingFee: config.shop.shippingFee,
      server: config.serverName
    }
  });
});

module.exports = router;
