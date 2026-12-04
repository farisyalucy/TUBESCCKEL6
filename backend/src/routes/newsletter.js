/**
 * POST /api/newsletter -> menyimpan email pelanggan newsletter.
 * Email yang sudah terdaftar tidak dianggap error, cukup dibalas "already_subscribed".
 */
const express = require("express");
const { pool } = require("../db");
const { validateNewsletter } = require("../lib/validate");

const router = express.Router();

router.post("/", async (req, res) => {
  const { email } = validateNewsletter(req.body);

  const [result] = await pool.query("INSERT IGNORE INTO newsletter_subscribers (email) VALUES (?)", [email]);
  const isNew = result.affectedRows === 1;

  res.status(isNew ? 201 : 200).json({
    data: { email, status: isNew ? "subscribed" : "already_subscribed" }
  });
});

module.exports = router;
