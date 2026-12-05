/**
 * GET /api/products        -> daftar produk aktif (opsional: ?category=kucing&kind=product&q=salmon)
 * GET /api/products/:id    -> detail satu produk
 */
const express = require("express");
const { pool } = require("../db");
const HttpError = require("../lib/http-error");
const { PRODUCT_ID_PATTERN } = require("../lib/validate");

const router = express.Router();

const BASE_QUERY = `
  SELECT p.id, p.kind, p.name, p.variant, p.price, p.stock, p.image_url, p.image_alt,
         p.media_style, p.badge_label, p.badge_tone, p.rating, p.review_count,
         GROUP_CONCAT(pc.category ORDER BY pc.category SEPARATOR ',') AS categories
  FROM products p
  LEFT JOIN product_categories pc ON pc.product_id = p.id
`;

function toProductDto(row) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    variant: row.variant,
    price: row.price,
    stock: row.stock,
    inStock: row.stock > 0,
    image: row.image_url,
    imageAlt: row.image_alt,
    mediaStyle: row.media_style,
    badge: row.badge_label ? { label: row.badge_label, tone: row.badge_tone || "grape" } : null,
    rating: row.rating === null ? null : Number(row.rating),
    reviewCount: row.review_count,
    categories: row.categories ? row.categories.split(",") : []
  };
}

router.get("/", async (req, res) => {
  const where = ["p.is_active = 1"];
  const params = [];

  const category = typeof req.query.category === "string" ? req.query.category.trim().toLowerCase() : "";
  if (category) {
    where.push("p.id IN (SELECT product_id FROM product_categories WHERE category = ?)");
    params.push(category);
  }

  const kind = typeof req.query.kind === "string" ? req.query.kind.trim().toLowerCase() : "";
  if (kind) {
    if (!["product", "bundle"].includes(kind)) {
      throw new HttpError(400, "INVALID_KIND", 'Parameter kind harus "product" atau "bundle".');
    }
    where.push("p.kind = ?");
    params.push(kind);
  }

  const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 60) : "";
  if (search) {
    where.push("(p.name LIKE ? OR p.variant LIKE ?)");
    const pattern = `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    params.push(pattern, pattern);
  }

  const [rows] = await pool.query(
    `${BASE_QUERY} WHERE ${where.join(" AND ")} GROUP BY p.id ORDER BY p.sort_order, p.name`,
    params
  );

  res.set("Cache-Control", "no-cache");
  res.json({ data: rows.map(toProductDto) });
});

router.get("/:id", async (req, res) => {
  const { id } = req.params;
  if (!PRODUCT_ID_PATTERN.test(id)) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
  }

  const [rows] = await pool.query(`${BASE_QUERY} WHERE p.id = ? AND p.is_active = 1 GROUP BY p.id`, [id]);
  if (rows.length === 0) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
  }

  res.set("Cache-Control", "no-cache");
  res.json({ data: toProductDto(rows[0]) });
});

module.exports = router;
