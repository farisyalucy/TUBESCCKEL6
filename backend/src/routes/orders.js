/**
 * POST /api/orders -> membuat pesanan dari isi keranjang.
 *
 * Alur di dalam satu transaksi database:
 * 1. Kunci baris produk yang dibeli (SELECT ... FOR UPDATE) supaya dua server
 *    yang memproses checkout bersamaan tidak menjual stok yang sama.
 * 2. Cek produk aktif dan stok cukup.
 * 3. Hitung subtotal, ongkir, dan total di server (harga dari browser tidak dipercaya).
 * 4. Simpan pesanan + rinciannya, lalu kurangi stok.
 */
const crypto = require("node:crypto");
const express = require("express");
const config = require("../config");
const { pool, withTransaction } = require("../db");
const HttpError = require("../lib/http-error");
const { validateOrder, validateIdempotencyKey } = require("../lib/validate");

const router = express.Router();

const ORDER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_CODE_ATTEMPTS = 5;

// Tanggal di kode pesanan mengikuti WIB, contoh: PWT-261204-K7M2QX untuk 4 Desember 2026.
const WIB_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "2-digit",
  month: "2-digit",
  day: "2-digit"
});

function generateOrderCode(now = new Date()) {
  const date = WIB_DATE.format(now).replace(/-/g, "");
  const bytes = crypto.randomBytes(6);
  const suffix = [...bytes].map((byte) => ORDER_CODE_ALPHABET[byte % ORDER_CODE_ALPHABET.length]).join("");
  return `PWT-${date}-${suffix}`;
}

function calculateShipping(subtotal) {
  return subtotal >= config.shop.freeShippingMin ? 0 : config.shop.shippingFee;
}

function isDuplicateKeyOn(error, keyName) {
  return error && error.code === "ER_DUP_ENTRY" && String(error.message).includes(keyName);
}

async function loadOrderSummary(executor, where, value) {
  const [orders] = await executor.query(
    `SELECT id, order_code, customer_name, subtotal, shipping_fee, total, status, served_by, created_at
     FROM orders WHERE ${where} = ? LIMIT 1`,
    [value]
  );
  if (orders.length === 0) return null;
  const order = orders[0];

  const [items] = await executor.query(
    `SELECT product_id, product_name, product_variant, unit_price, quantity, line_total
     FROM order_items WHERE order_id = ? ORDER BY id`,
    [order.id]
  );

  return {
    orderCode: order.order_code,
    status: order.status,
    customerName: order.customer_name,
    subtotal: order.subtotal,
    shippingFee: order.shipping_fee,
    total: order.total,
    servedBy: order.served_by,
    createdAt: order.created_at,
    items: items.map((item) => ({
      productId: item.product_id,
      name: item.product_name,
      variant: item.product_variant,
      unitPrice: item.unit_price,
      quantity: item.quantity,
      lineTotal: item.line_total
    }))
  };
}

async function createOrder({ customer, items }, idempotencyKey) {
  return withTransaction(async (connection) => {
    // Urutkan id supaya urutan penguncian selalu sama dan mengurangi risiko deadlock.
    const productIds = items.map((item) => item.productId).sort();
    const [rows] = await connection.query(
      `SELECT id, name, variant, price, stock, is_active
       FROM products WHERE id IN (?) ORDER BY id FOR UPDATE`,
      [productIds]
    );
    const productsById = new Map(rows.map((row) => [row.id, row]));

    const unavailable = [];
    const insufficient = [];
    for (const item of items) {
      const product = productsById.get(item.productId);
      if (!product || !product.is_active) {
        unavailable.push({ productId: item.productId });
      } else if (product.stock < item.quantity) {
        insufficient.push({ productId: item.productId, name: product.name, available: product.stock });
      }
    }

    if (unavailable.length > 0) {
      throw new HttpError(409, "PRODUCT_UNAVAILABLE", "Ada produk di keranjang yang sudah tidak tersedia.", {
        products: unavailable
      });
    }
    if (insufficient.length > 0) {
      const first = insufficient[0];
      const message =
        first.available > 0
          ? `Stok ${first.name} tinggal ${first.available}. Kurangi jumlahnya, ya.`
          : `Stok ${first.name} sedang habis.`;
      throw new HttpError(409, "INSUFFICIENT_STOCK", message, { products: insufficient });
    }

    const lines = items.map((item) => {
      const product = productsById.get(item.productId);
      return {
        productId: product.id,
        name: product.name,
        variant: product.variant,
        unitPrice: product.price,
        quantity: item.quantity,
        lineTotal: product.price * item.quantity
      };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const shippingFee = calculateShipping(subtotal);
    const total = subtotal + shippingFee;

    let orderId = null;
    for (let attempt = 1; orderId === null; attempt += 1) {
      try {
        const [result] = await connection.query(
          `INSERT INTO orders
             (order_code, idempotency_key, customer_name, customer_phone, customer_email,
              shipping_address, notes, subtotal, shipping_fee, total, served_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateOrderCode(),
            idempotencyKey,
            customer.name,
            customer.phone,
            customer.email,
            customer.address,
            customer.notes,
            subtotal,
            shippingFee,
            total,
            config.serverName
          ]
        );
        orderId = result.insertId;
      } catch (error) {
        // Kode pesanan acak sangat jarang bentrok, tapi kalau terjadi cukup buat ulang.
        if (isDuplicateKeyOn(error, "uq_orders_code") && attempt < MAX_CODE_ATTEMPTS) continue;
        throw error;
      }
    }

    await connection.query(
      `INSERT INTO order_items
         (order_id, product_id, product_name, product_variant, unit_price, quantity, line_total)
       VALUES ?`,
      [lines.map((line) => [orderId, line.productId, line.name, line.variant, line.unitPrice, line.quantity, line.lineTotal])]
    );

    for (const line of lines) {
      await connection.query("UPDATE products SET stock = stock - ? WHERE id = ?", [line.quantity, line.productId]);
    }

    return loadOrderSummary(connection, "id", orderId);
  });
}

router.post("/", async (req, res) => {
  const idempotencyKey = validateIdempotencyKey(req.get("Idempotency-Key"));
  const order = validateOrder(req.body);

  // Permintaan yang sama dikirim ulang (contoh: koneksi putus lalu dicoba lagi)
  // -> kembalikan pesanan yang sudah ada, jangan buat pesanan baru.
  if (idempotencyKey) {
    const existing = await loadOrderSummary(pool, "idempotency_key", idempotencyKey);
    if (existing) return res.status(200).json({ data: existing, replayed: true });
  }

  try {
    const created = await createOrder(order, idempotencyKey);
    res.status(201).json({ data: created });
  } catch (error) {
    if (idempotencyKey && isDuplicateKeyOn(error, "uq_orders_idempotency")) {
      const existing = await loadOrderSummary(pool, "idempotency_key", idempotencyKey);
      if (existing) return res.status(200).json({ data: existing, replayed: true });
    }
    throw error;
  }
});

module.exports = router;
