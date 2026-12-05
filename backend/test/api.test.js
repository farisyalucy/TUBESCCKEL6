/**
 * Test otomatis API Pawtopia terhadap MySQL sungguhan.
 * Memakai database terpisah (default: pawtopia_test) yang dibuat ulang setiap kali test jalan,
 * jadi data asli di database "pawtopia" tidak tersentuh.
 *
 * Jalankan: npm test
 */
process.env.DB_NAME = process.env.TEST_DB_NAME || "pawtopia_test";
process.env.NODE_ENV = "test";
process.env.SERVER_NAME = "test-server";
process.env.RATE_LIMIT_MAX_WRITES = "1000";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { setupDatabase } = require("../src/db-setup");
const { pool } = require("../src/db");
const { createApp } = require("../src/app");

let server;
let baseUrl;

const validCustomer = {
  name: "Naufal Adya Pradana",
  phone: "0812 3456 7890",
  address: "Jl. Margonda Raya No. 100, Depok, Jawa Barat"
};

async function api(method, path, body, headers = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Bukan JSON (contoh: file HTML).
  }
  return { status: response.status, headers: response.headers, json, text };
}

async function stockOf(productId) {
  const [[row]] = await pool.query("SELECT stock FROM products WHERE id = ?", [productId]);
  return row.stock;
}

before(async () => {
  await setupDatabase({ database: process.env.DB_NAME, reset: true });
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test("GET /api/health melaporkan server dan database sehat", async () => {
  const res = await api("GET", "/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.json.status, "ok");
  assert.equal(res.json.server, "test-server");
  assert.equal(res.json.database.status, "up");
  assert.equal(res.headers.get("x-served-by"), "test-server");
});

test("GET /api/config mengembalikan aturan ongkir", async () => {
  const res = await api("GET", "/api/config");
  assert.equal(res.status, 200);
  assert.deepEqual(
    { min: res.json.data.freeShippingMin, fee: res.json.data.shippingFee },
    { min: 150000, fee: 15000 }
  );
});

test("GET /api/products mengembalikan 8 produk dan 2 paket sesuai urutan frontend", async () => {
  const res = await api("GET", "/api/products");
  assert.equal(res.status, 200);
  const ids = res.json.data.map((product) => product.id);
  assert.deepEqual(ids, [
    "salmon", "tuna", "chicken", "purrplay", "fetch", "softpaw", "cloudbed", "cleanpaws",
    "bundle-kucing", "bundle-anjing"
  ]);

  const salmon = res.json.data[0];
  assert.equal(salmon.price, 149000);
  assert.equal(salmon.variant, "Makanan kucing · 1.5 kg");
  assert.deepEqual(salmon.categories, ["kucing", "makanan"]);
  assert.deepEqual(salmon.badge, { label: "Best seller", tone: "grape" });
  assert.equal(salmon.rating, 4.9);
});

test("GET /api/products mendukung filter kategori, jenis, dan pencarian", async () => {
  const byCategory = await api("GET", "/api/products?category=grooming");
  assert.deepEqual(byCategory.json.data.map((p) => p.id), ["softpaw", "cleanpaws"]);

  const bundles = await api("GET", "/api/products?kind=bundle");
  assert.deepEqual(bundles.json.data.map((p) => p.id), ["bundle-kucing", "bundle-anjing"]);

  const search = await api("GET", "/api/products?q=salmon");
  assert.deepEqual(search.json.data.map((p) => p.id), ["salmon"]);

  const badKind = await api("GET", "/api/products?kind=apa");
  assert.equal(badKind.status, 400);
});

test("GET /api/products/:id mengembalikan detail atau 404", async () => {
  const found = await api("GET", "/api/products/tuna");
  assert.equal(found.status, 200);
  assert.equal(found.json.data.name, "Tuna Dream");

  const missing = await api("GET", "/api/products/tidak-ada");
  assert.equal(missing.status, 404);
  assert.equal(missing.json.error.code, "PRODUCT_NOT_FOUND");
});

test("POST /api/newsletter menyimpan email dan tidak menggandakan", async () => {
  const first = await api("POST", "/api/newsletter", { email: "  Halo@Pawtopia.ID " });
  assert.equal(first.status, 201);
  assert.equal(first.json.data.email, "halo@pawtopia.id");
  assert.equal(first.json.data.status, "subscribed");

  const again = await api("POST", "/api/newsletter", { email: "halo@pawtopia.id" });
  assert.equal(again.status, 200);
  assert.equal(again.json.data.status, "already_subscribed");

  const invalid = await api("POST", "/api/newsletter", { email: "bukan-email" });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.json.error.details.fields.email);
});

test("POST /api/orders menghitung harga di server dan mengurangi stok", async () => {
  const before = { salmon: await stockOf("salmon"), tuna: await stockOf("tuna") };

  const res = await api("POST", "/api/orders", {
    customer: { ...validCustomer, notes: "Tolong dibungkus rapi" },
    items: [
      { productId: "salmon", quantity: 1, price: 1 },
      { productId: "tuna", quantity: 2 },
      { productId: "salmon", quantity: 1 }
    ]
  });

  assert.equal(res.status, 201);
  const order = res.json.data;
  assert.match(order.orderCode, /^PWT-\d{6}-[A-Z2-9]{6}$/);
  assert.equal(order.subtotal, 149000 * 2 + 35000 * 2);
  assert.equal(order.shippingFee, 0, "subtotal di atas 150.000 harus gratis ongkir");
  assert.equal(order.total, order.subtotal);
  assert.equal(order.servedBy, "test-server");
  assert.deepEqual(order.items.map((item) => [item.productId, item.quantity]), [["salmon", 2], ["tuna", 2]]);

  assert.equal(await stockOf("salmon"), before.salmon - 2);
  assert.equal(await stockOf("tuna"), before.tuna - 2);

  const [[saved]] = await pool.query("SELECT customer_phone, notes FROM orders WHERE order_code = ?", [order.orderCode]);
  assert.equal(saved.customer_phone, "081234567890");
  assert.equal(saved.notes, "Tolong dibungkus rapi");
});

test("POST /api/orders memberi ongkir jika belanja di bawah batas gratis ongkir", async () => {
  const res = await api("POST", "/api/orders", { customer: validCustomer, items: [{ productId: "tuna", quantity: 1 }] });
  assert.equal(res.status, 201);
  assert.equal(res.json.data.subtotal, 35000);
  assert.equal(res.json.data.shippingFee, 15000);
  assert.equal(res.json.data.total, 50000);
});

test("POST /api/orders menolak data pembeli yang tidak valid", async () => {
  const res = await api("POST", "/api/orders", {
    customer: { name: "A", phone: "12345", email: "salah", address: "pendek" },
    items: []
  });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(res.json.error.details.fields).sort(), ["address", "email", "items", "name", "phone"]);
});

test("POST /api/orders menolak produk yang tidak ada dan stok yang kurang", async () => {
  const unknown = await api("POST", "/api/orders", { customer: validCustomer, items: [{ productId: "hantu", quantity: 1 }] });
  assert.equal(unknown.status, 409);
  assert.equal(unknown.json.error.code, "PRODUCT_UNAVAILABLE");

  const stockBefore = await stockOf("cloudbed");
  const tooMany = await api("POST", "/api/orders", {
    customer: validCustomer,
    items: [{ productId: "tuna", quantity: 1 }, { productId: "cloudbed", quantity: stockBefore + 1 }]
  });
  assert.equal(tooMany.status, 409);
  assert.equal(tooMany.json.error.code, "INSUFFICIENT_STOCK");
  assert.equal(await stockOf("cloudbed"), stockBefore, "stok tidak boleh berubah jika pesanan gagal");
});

test("POST /api/orders dengan Idempotency-Key yang sama tidak membuat pesanan dobel", async () => {
  const headers = { "Idempotency-Key": "checkout-test-123456" };
  const body = { customer: validCustomer, items: [{ productId: "fetch", quantity: 1 }] };
  const stockBefore = await stockOf("fetch");

  const [first, second] = await Promise.all([
    api("POST", "/api/orders", body, headers),
    api("POST", "/api/orders", body, headers)
  ]);
  const statuses = [first.status, second.status].sort();
  assert.deepEqual(statuses, [200, 201]);
  assert.equal(first.json.data.orderCode, second.json.data.orderCode);
  assert.equal(await stockOf("fetch"), stockBefore - 1);
});

test("Checkout bersamaan untuk stok terakhir hanya berhasil satu kali", async () => {
  await pool.query("UPDATE products SET stock = 1 WHERE id = 'purrplay'");
  const body = { customer: validCustomer, items: [{ productId: "purrplay", quantity: 1 }] };

  const results = await Promise.all(Array.from({ length: 5 }, () => api("POST", "/api/orders", body)));
  const statuses = results.map((res) => res.status).sort();
  assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
  assert.equal(await stockOf("purrplay"), 0);

  const list = await api("GET", "/api/products/purrplay");
  assert.equal(list.json.data.inStock, false);
});

test("Endpoint yang tidak ada dan JSON rusak dibalas dengan format error yang rapi", async () => {
  const missing = await api("GET", "/api/tidak-ada");
  assert.equal(missing.status, 404);
  assert.equal(missing.json.error.code, "NOT_FOUND");

  const broken = await api("POST", "/api/orders", "{rusak");
  assert.equal(broken.status, 400);
  assert.equal(broken.json.error.code, "INVALID_JSON");
});

test("Frontend disajikan dari server yang sama", async () => {
  const home = await api("GET", "/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type"), /text\/html/);
  assert.match(home.text, /Pawtopia/);

  const asset = await api("GET", "/assets/favicon.svg");
  assert.equal(asset.status, 200);
});
