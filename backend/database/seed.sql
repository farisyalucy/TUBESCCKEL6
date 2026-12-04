-- =========================================================
-- Pawtopia - data awal katalog (sesuai tampilan frontend)
-- Aman dijalankan ulang: data produk diperbarui, stok yang sudah
-- berjalan TIDAK direset, dan pesanan tidak disentuh.
-- Sintaks VALUES() dipakai supaya jalan di MySQL 8 dan MariaDB (XAMPP).
-- =========================================================

INSERT INTO products
  (id, kind, name, variant, price, stock, image_url, image_alt, media_style, badge_label, badge_tone, rating, review_count, sort_order)
VALUES
  ('salmon',        'product', 'Salmon Crunch',     'Makanan kucing · 1.5 kg',          149000, 120, 'assets/product-salmon.svg',   'Kemasan makanan kucing Salmon Crunch',                            'salmon',  'Best seller',  'grape', 4.9, 312, 10),
  ('tuna',          'product', 'Tuna Dream',        'Makanan basah kucing · 6 × 85 g',   35000, 200, 'assets/product-tuna.svg',     'Pouch makanan basah kucing Tuna Dream',                           'tuna',    'Baru',         'pink',  4.8, 198, 20),
  ('chicken',       'product', 'Chicken Feast',     'Makanan anjing · 3 kg',            189000,  80, 'assets/product-chicken.svg',  'Kemasan makanan anjing Chicken Feast',                            'chicken', 'High protein', 'aqua',  4.9, 241, 30),
  ('purrplay',      'product', 'Purr Play Kit',     'Mainan kucing · 4 pcs',             89000,  60, 'assets/product-toy-cat.svg',  'Set mainan kucing Purr Play dengan bola benang dan tongkat bulu', 'purr',    'Favorit',      'grape', 4.8, 174, 40),
  ('fetch',         'product', 'Fetch Frenzy',      'Mainan anjing · 3 pcs',             69000,  60, 'assets/product-toy-dog.svg',  'Set mainan anjing Fetch Frenzy dengan bola dan tali',             'fetch',   'Baru',         'pink',  4.7,  87, 50),
  ('softpaw',       'product', 'Soft Paw Wash',     'Sampo kucing & anjing · 400 ml',    79000,  90, 'assets/product-shampoo.svg',  'Botol sampo hewan Soft Paw Wash',                                 'softpaw', 'Vet pick',     'aqua',  4.9, 156, 60),
  ('cloudbed',      'product', 'Cloud Nine Bed',    'Kasur pet · ukuran M/L',           249000,  40, 'assets/product-bed.svg',      'Kasur hewan Cloud Nine dengan kucing oranye yang tidur',          'bed',     'Baru',         'pink',  4.8,  64, 70),
  ('cleanpaws',     'product', 'Clean Paws Litter', 'Pasir kucing · 5 L',               119000, 100, 'assets/product-litter.svg',   'Kemasan pasir kucing Clean Paws Litter',                          'litter',  'Hemat',        'grape', 4.8, 132, 80),
  ('bundle-kucing', 'bundle',  'Pawtopia Box',      'Langganan bulanan · Kucing',       129000, 500, 'assets/pawtopia-box.svg',     'Box langganan bulanan Pawtopia untuk kucing',                     NULL,      NULL,           NULL,    NULL,    0, 90),
  ('bundle-anjing', 'bundle',  'Pawtopia Box',      'Langganan bulanan · Anjing',       129000, 500, 'assets/pawtopia-box.svg',     'Box langganan bulanan Pawtopia untuk anjing',                     NULL,      NULL,           NULL,    NULL,    0, 91)
ON DUPLICATE KEY UPDATE
  kind         = VALUES(kind),
  name         = VALUES(name),
  variant      = VALUES(variant),
  price        = VALUES(price),
  image_url    = VALUES(image_url),
  image_alt    = VALUES(image_alt),
  media_style  = VALUES(media_style),
  badge_label  = VALUES(badge_label),
  badge_tone   = VALUES(badge_tone),
  rating       = VALUES(rating),
  review_count = VALUES(review_count),
  sort_order   = VALUES(sort_order);

INSERT IGNORE INTO product_categories (product_id, category) VALUES
  ('salmon',        'kucing'),  ('salmon',    'makanan'),
  ('tuna',          'kucing'),  ('tuna',      'makanan'),
  ('chicken',       'anjing'),  ('chicken',   'makanan'),
  ('purrplay',      'kucing'),  ('purrplay',  'mainan'),
  ('fetch',         'anjing'),  ('fetch',     'mainan'),
  ('softpaw',       'kucing'),  ('softpaw',   'anjing'),  ('softpaw', 'grooming'),
  ('cloudbed',      'kucing'),  ('cloudbed',  'anjing'),
  ('cleanpaws',     'kucing'),  ('cleanpaws', 'grooming'),
  ('bundle-kucing', 'kucing'),
  ('bundle-anjing', 'anjing');
