-- =========================================================
-- Pawtopia - struktur database (MySQL 8)
-- Aman dijalankan berulang kali karena memakai IF NOT EXISTS.
-- Jalankan lewat: npm run db:init
-- =========================================================

-- Katalog produk dan paket langganan.
CREATE TABLE IF NOT EXISTS products (
  id            VARCHAR(40)       NOT NULL,
  kind          ENUM('product', 'bundle') NOT NULL DEFAULT 'product',
  name          VARCHAR(100)      NOT NULL,
  variant       VARCHAR(150)      NOT NULL,
  price         INT UNSIGNED      NOT NULL,
  stock         INT UNSIGNED      NOT NULL DEFAULT 0,
  image_url     VARCHAR(255)      NOT NULL,
  image_alt     VARCHAR(255)      NOT NULL DEFAULT '',
  media_style   VARCHAR(40)       NULL COMMENT 'Akhiran class CSS product-media--<media_style> di frontend',
  badge_label   VARCHAR(40)       NULL,
  badge_tone    ENUM('grape', 'pink', 'aqua') NULL,
  rating        DECIMAL(2, 1)     NULL,
  review_count  INT UNSIGNED      NOT NULL DEFAULT 0,
  sort_order    SMALLINT          NOT NULL DEFAULT 0,
  is_active     TINYINT(1)        NOT NULL DEFAULT 1,
  created_at    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_products_listing (is_active, kind, sort_order)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- Satu produk bisa masuk ke beberapa kategori (contoh: kucing + makanan).
CREATE TABLE IF NOT EXISTS product_categories (
  product_id  VARCHAR(40)  NOT NULL,
  category    VARCHAR(30)  NOT NULL,
  PRIMARY KEY (product_id, category),
  KEY idx_product_categories_category (category),
  CONSTRAINT fk_product_categories_product
    FOREIGN KEY (product_id) REFERENCES products (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- Pesanan dari halaman checkout.
CREATE TABLE IF NOT EXISTS orders (
  id                BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  order_code        VARCHAR(20)       NOT NULL,
  idempotency_key   VARCHAR(64)       NULL COMMENT 'Mencegah pesanan dobel saat tombol ditekan berkali-kali',
  customer_name     VARCHAR(100)      NOT NULL,
  customer_phone    VARCHAR(20)       NOT NULL,
  customer_email    VARCHAR(254)      NULL,
  shipping_address  VARCHAR(500)      NOT NULL,
  notes             VARCHAR(300)      NULL,
  subtotal          INT UNSIGNED      NOT NULL,
  shipping_fee      INT UNSIGNED      NOT NULL,
  total             INT UNSIGNED      NOT NULL,
  status            ENUM('pending', 'paid', 'shipped', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  served_by         VARCHAR(100)      NULL COMMENT 'Nama server (EC2) yang memproses pesanan',
  created_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_code (order_code),
  UNIQUE KEY uq_orders_idempotency (idempotency_key),
  KEY idx_orders_status (status),
  KEY idx_orders_created (created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- Rincian barang per pesanan. Nama dan harga disalin saat checkout
-- supaya riwayat pesanan tidak berubah walaupun harga produk diubah nanti.
CREATE TABLE IF NOT EXISTS order_items (
  id               BIGINT UNSIGNED    NOT NULL AUTO_INCREMENT,
  order_id         BIGINT UNSIGNED    NOT NULL,
  product_id       VARCHAR(40)        NOT NULL,
  product_name     VARCHAR(100)       NOT NULL,
  product_variant  VARCHAR(150)       NOT NULL,
  unit_price       INT UNSIGNED       NOT NULL,
  quantity         SMALLINT UNSIGNED  NOT NULL,
  line_total       INT UNSIGNED       NOT NULL,
  PRIMARY KEY (id),
  KEY idx_order_items_order (order_id),
  KEY idx_order_items_product (product_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product
    FOREIGN KEY (product_id) REFERENCES products (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- Pelanggan newsletter dari form di footer.
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  email       VARCHAR(254)     NOT NULL,
  created_at  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_newsletter_email (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
