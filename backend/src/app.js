/**
 * Menyusun aplikasi Express: keamanan, API, dan penyajian file frontend.
 * Dipisah dari server.js supaya bisa dipakai juga oleh test otomatis.
 */
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const config = require("./config");
const productsRouter = require("./routes/products");
const ordersRouter = require("./routes/orders");
const newsletterRouter = require("./routes/newsletter");
const systemRouter = require("./routes/system");
const { apiNotFound, errorHandler } = require("./middleware/errors");

function requestLogger(req, res, next) {
  // Health check dari Load Balancer datang tiap beberapa detik, jadi tidak dicatat agar log tetap bersih.
  if (req.path === "/api/health") return next();
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms ip=${req.ip}`);
  });
  next();
}

function servedBy(req, res, next) {
  // Menandai server mana yang menjawab. Berguna untuk membuktikan Load Balancer membagi request.
  res.set("X-Served-By", config.serverName);
  next();
}

function cors(req, res, next) {
  const origin = req.get("Origin");
  if (origin && config.corsOrigins.includes(origin)) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
    res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key");
    res.set("Access-Control-Expose-Headers", "X-Served-By");
    if (req.method === "OPTIONS") return res.sendStatus(204);
  }
  next();
}

function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.set("json spaces", config.env === "production" ? 0 : 2);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "style-src": ["'self'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "https://fonts.gstatic.com"],
          "img-src": ["'self'", "data:"],
          // Website diakses lewat HTTP di Load Balancer, jadi jangan paksa upgrade ke HTTPS.
          "upgrade-insecure-requests": null
        }
      },
      strictTransportSecurity: false
    })
  );
  app.use(servedBy);
  app.use(requestLogger);

  const api = express.Router();
  api.use(cors);
  api.use(express.json({ limit: "20kb" }));

  // Batasi request tulis (checkout & newsletter) per IP untuk mencegah spam.
  // Catatan: hitungan disimpan per server, jadi dengan 2 server batas efektifnya sampai 2x lipat.
  const writeLimiter = rateLimit({
    windowMs: config.rateLimit.windowMinutes * 60 * 1000,
    limit: config.rateLimit.maxWrites,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) => req.method !== "POST",
    handler: (req, res) => {
      res.status(429).json({
        error: { code: "TOO_MANY_REQUESTS", message: "Terlalu banyak percobaan. Tunggu beberapa menit, ya." }
      });
    }
  });

  api.use("/", systemRouter);
  api.use("/products", productsRouter);
  api.use("/orders", writeLimiter, ordersRouter);
  api.use("/newsletter", writeLimiter, newsletterRouter);
  api.use(apiNotFound);

  app.use("/api", api);

  if (config.staticDir) {
    if (!fs.existsSync(path.join(config.staticDir, "index.html"))) {
      console.warn(`Peringatan: index.html tidak ditemukan di STATIC_DIR (${config.staticDir}). Frontend tidak disajikan.`);
    }
    app.use(
      express.static(config.staticDir, {
        index: "index.html",
        maxAge: "1h",
        setHeaders(res, filePath) {
          // HTML selalu dicek ulang supaya perubahan frontend langsung terlihat setelah deploy.
          if (filePath.endsWith(".html")) res.set("Cache-Control", "no-cache");
        }
      })
    );
  }

  app.use((req, res) => {
    res.status(404).type("text/plain; charset=utf-8").send("404 - Halaman tidak ditemukan.");
  });

  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
