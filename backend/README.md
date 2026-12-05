# Pawtopia Backend

Backend REST API untuk website toko hewan **Pawtopia**, dibuat untuk Tugas Besar Cloud Computing Kelompok 6. Backend ini menyimpan katalog produk, pesanan (checkout), dan pelanggan newsletter di database MySQL, sekaligus menyajikan file frontend dari folder `pawtopia-petshop`.

Teknologi: **Node.js + Express 5 + MySQL 8** (driver `mysql2`).

## Daftar Isi

1. [Arsitektur](#1-arsitektur)
2. [Struktur Folder](#2-struktur-folder)
3. [Menjalankan di Laptop](#3-menjalankan-di-laptop)
4. [Konfigurasi .env](#4-konfigurasi-env)
5. [Dokumentasi API](#5-dokumentasi-api)
6. [Struktur Database](#6-struktur-database)
7. [Panduan Deploy ke AWS](#7-panduan-deploy-ke-aws)
8. [Demo Load Balancer](#8-demo-load-balancer)
9. [Testing](#9-testing)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Arsitektur

```
                         Pengunjung (browser)
                                 |
                                 v
                 +-------------------------------+
                 |  Application Load Balancer    |   <- Load Balancer
                 |  (HTTP :80, health check      |
                 |   ke /api/health)             |
                 +-------------------------------+
                        |                 |
                        v                 v
            +-------------------+ +-------------------+
            | EC2 web-server-1  | | EC2 web-server-2  |   <- Web Server
            | Nginx :80         | | Nginx :80         |
            |   -> Node.js:3000 | |   -> Node.js:3000 |
            +-------------------+ +-------------------+
                        |                 |
                        v                 v
                 +-------------------------------+
                 |  Amazon RDS MySQL             |   <- Database Server
                 |  (dipakai bersama)            |
                 +-------------------------------+
```

Poin penting desainnya:

1. **Stateless** - server tidak menyimpan data apa pun di dirinya sendiri (tidak ada session, tidak ada file upload). Semua data ada di RDS, jadi request boleh dilayani server mana saja. Keranjang belanja disimpan di browser pengunjung (`localStorage`).
2. **Harga dihitung di server** - browser hanya mengirim id produk dan jumlah. Harga, ongkir, dan total dihitung ulang dari database, jadi tidak bisa dicurangi dari browser.
3. **Aman untuk banyak server** - checkout memakai transaksi database dan penguncian baris (`SELECT ... FOR UPDATE`), jadi dua server yang memproses checkout bersamaan tidak akan menjual stok yang sama dua kali.
4. **Anti pesanan dobel** - setiap checkout membawa header `Idempotency-Key`. Kalau request yang sama terkirim dua kali (misalnya koneksi putus lalu dicoba lagi), backend mengembalikan pesanan yang sudah ada.
5. **Bisa dipantau** - setiap response membawa header `X-Served-By` berisi nama server, dan setiap pesanan menyimpan kolom `served_by`. Ini bukti bahwa Load Balancer membagi beban.

## 2. Struktur Folder

```
backend/
├── database/
│   ├── schema.sql          # Struktur tabel
│   └── seed.sql            # Data awal 8 produk + 2 paket langganan
├── deploy/
│   ├── nginx-pawtopia.conf # Config Nginx untuk tiap EC2
│   └── pawtopia.service    # Service systemd (auto start saat EC2 menyala)
├── scripts/
│   └── init-db.js          # npm run db:init
├── src/
│   ├── server.js           # Titik masuk aplikasi
│   ├── app.js              # Susunan Express (keamanan, API, file statis)
│   ├── config.js           # Membaca .env
│   ├── db.js               # Connection pool MySQL
│   ├── db-setup.js         # Membuat database, tabel, data awal
│   ├── lib/                # Validasi input dan class error
│   ├── middleware/         # Penanganan error terpusat
│   └── routes/             # products, orders, newsletter, health/config
├── test/
│   └── api.test.js         # 14 test otomatis
├── .env.example            # Contoh konfigurasi
└── package.json
```

## 3. Menjalankan di Laptop

Kebutuhan: **Node.js 20 atau lebih baru** dan **MySQL 8** (MySQL Installer, Laragon, atau MariaDB bawaan XAMPP juga bisa).

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `.env`, isi koneksi MySQL lokal dan ubah `DB_SSL=false`:

```
DB_HOST=127.0.0.1
DB_USER=root
DB_PASSWORD=password_mysql_kamu
DB_NAME=pawtopia
DB_SSL=false
```

Buat tabel dan data awal, lalu jalankan:

```bash
npm run db:init
npm start
```

Buka **http://localhost:3000**. Website dan API berjalan dari alamat yang sama.

Perintah lain:

| Perintah | Fungsi |
| --- | --- |
| `npm start` | Menjalankan server |
| `npm run dev` | Menjalankan server dan restart otomatis saat kode diubah |
| `npm run db:init` | Membuat database, tabel, dan data awal (aman diulang, stok dan pesanan tidak direset) |
| `npm run db:reset` | Menghapus semua tabel lalu membuat ulang (semua pesanan hilang) |
| `npm test` | Menjalankan test otomatis |

## 4. Konfigurasi .env

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port aplikasi Node.js |
| `SERVER_NAME` | hostname | Nama server di header `X-Served-By`. Kosongkan untuk memakai hostname EC2 |
| `DB_HOST` | `127.0.0.1` | Endpoint RDS |
| `DB_PORT` | `3306` | Port MySQL |
| `DB_USER` | `pawtopia` | Username database |
| `DB_PASSWORD` | - | Password database |
| `DB_NAME` | `pawtopia` | Nama database |
| `DB_SSL` | `false` | `true` untuk RDS (koneksi TLS dengan sertifikat Amazon RDS) |
| `DB_CONNECTION_LIMIT` | `10` | Jumlah maksimal koneksi per server |
| `FREE_SHIPPING_MIN` | `150000` | Minimal belanja untuk gratis ongkir |
| `SHIPPING_FEE` | `15000` | Ongkir jika belum mencapai batas gratis ongkir |
| `STATIC_DIR` | `../pawtopia-petshop` | Folder frontend. Isi `none` untuk mode API saja |
| `CORS_ORIGINS` | kosong | Domain frontend lain yang boleh memanggil API (jika frontend di-hosting terpisah, misal S3) |

## 5. Dokumentasi API

Semua response berformat JSON. Response sukses dibungkus `data`, response gagal dibungkus `error`:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Ada data yang belum benar. Cek lagi, ya.", "details": { "fields": { "phone": "Nomor HP tidak valid. Contoh: 081234567890." } } } }
```

### GET /api/health

Dipakai Load Balancer untuk mengecek kesehatan server. Status `200` jika aplikasi dan database normal, `503` jika database tidak bisa dihubungi.

```json
{
  "status": "ok",
  "server": "ip-172-31-10-20",
  "database": { "status": "up", "latencyMs": 2 },
  "uptimeSeconds": 3600,
  "timestamp": "2026-12-04T03:30:00.000Z"
}
```

### GET /api/config

Aturan toko untuk frontend.

```json
{ "data": { "currency": "IDR", "freeShippingMin": 150000, "shippingFee": 15000, "server": "ip-172-31-10-20" } }
```

### GET /api/products

Daftar produk aktif. Parameter opsional: `category` (kucing, anjing, makanan, mainan, grooming), `kind` (product atau bundle), `q` (kata kunci).

Contoh: `GET /api/products?category=kucing&kind=product`

```json
{
  "data": [
    {
      "id": "salmon",
      "kind": "product",
      "name": "Salmon Crunch",
      "variant": "Makanan kucing · 1.5 kg",
      "price": 149000,
      "stock": 120,
      "inStock": true,
      "image": "assets/product-salmon.svg",
      "imageAlt": "Kemasan makanan kucing Salmon Crunch",
      "mediaStyle": "salmon",
      "badge": { "label": "Best seller", "tone": "grape" },
      "rating": 4.9,
      "reviewCount": 312,
      "categories": ["kucing", "makanan"]
    }
  ]
}
```

### GET /api/products/:id

Detail satu produk. `404` jika tidak ditemukan.

### POST /api/orders

Membuat pesanan. Header opsional `Idempotency-Key` (8-64 karakter huruf, angka, atau tanda hubung) untuk mencegah pesanan dobel.

Request:

```json
{
  "customer": {
    "name": "Naufal Adya Pradana",
    "phone": "081234567890",
    "email": "naufal@example.com",
    "address": "Jl. Margonda Raya No. 100, Depok",
    "notes": "Titip di pos satpam"
  },
  "items": [
    { "productId": "salmon", "quantity": 1 },
    { "productId": "tuna", "quantity": 2 }
  ]
}
```

Response `201`:

```json
{
  "data": {
    "orderCode": "PWT-261204-K7M2QX",
    "status": "pending",
    "customerName": "Naufal Adya Pradana",
    "subtotal": 219000,
    "shippingFee": 0,
    "total": 219000,
    "servedBy": "ip-172-31-10-20",
    "createdAt": "2026-12-04T03:30:00.000Z",
    "items": [
      { "productId": "salmon", "name": "Salmon Crunch", "variant": "Makanan kucing · 1.5 kg", "unitPrice": 149000, "quantity": 1, "lineTotal": 149000 },
      { "productId": "tuna", "name": "Tuna Dream", "variant": "Makanan basah kucing · 6 × 85 g", "unitPrice": 35000, "quantity": 2, "lineTotal": 70000 }
    ]
  }
}
```

Aturan validasi: nama 2-100 karakter, nomor HP format Indonesia (`08...`, `628...`, atau `+628...`), email opsional, alamat 10-500 karakter, catatan opsional maksimal 300 karakter, maksimal 99 pcs per produk.

Kemungkinan error:

| Status | Kode | Arti |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Data pembeli atau isi keranjang tidak valid (detail per field di `details.fields`) |
| 409 | `PRODUCT_UNAVAILABLE` | Ada produk yang tidak ada atau sudah dinonaktifkan |
| 409 | `INSUFFICIENT_STOCK` | Stok tidak cukup (sisa stok ada di `details.products`) |
| 429 | `TOO_MANY_REQUESTS` | Terlalu banyak percobaan dari IP yang sama |
| 503 | `DATABASE_UNAVAILABLE` | Database tidak bisa dihubungi |

### POST /api/newsletter

Request: `{ "email": "halo@pawtopia.id" }`

Response `201` untuk email baru (`"status": "subscribed"`), atau `200` jika email sudah terdaftar (`"status": "already_subscribed"`).

## 6. Struktur Database

```
products (1) ──< product_categories
products (1) ──< order_items >── (1) orders
newsletter_subscribers
```

| Tabel | Isi |
| --- | --- |
| `products` | Katalog produk dan paket langganan: harga, stok, gambar, badge, rating |
| `product_categories` | Kategori tiap produk (satu produk bisa beberapa kategori) |
| `orders` | Data pesanan: kode pesanan, data pembeli, subtotal, ongkir, total, status, server yang memproses |
| `order_items` | Rincian barang per pesanan. Nama dan harga disalin saat checkout supaya riwayat tidak berubah walau harga produk diubah |
| `newsletter_subscribers` | Email pelanggan newsletter (unik) |

Semua waktu disimpan dalam UTC. Detail kolom ada di [`database/schema.sql`](database/schema.sql).

Contoh query untuk melihat pesanan saat demo:

```sql
SELECT order_code, customer_name, total, status, served_by, created_at
FROM orders ORDER BY created_at DESC;
```

## 7. Panduan Deploy ke AWS

Panduan ringkas untuk anggota yang mengurus deploy. Semua resource dibuat di **region yang sama** (contoh: Asia Pacific (Singapore) `ap-southeast-1`) dan **VPC default**.

### 7.1 Security Group

Buat tiga Security Group berantai supaya database tidak bisa diakses langsung dari internet:

| Nama | Inbound rule |
| --- | --- |
| `pawtopia-alb-sg` | HTTP 80 dari `0.0.0.0/0` |
| `pawtopia-web-sg` | HTTP 80 dari `pawtopia-alb-sg`, SSH 22 dari My IP |
| `pawtopia-db-sg` | MySQL/Aurora 3306 dari `pawtopia-web-sg` |

### 7.2 Database Server (Amazon RDS)

1. RDS > Create database > **Standard create** > Engine **MySQL** (versi 8.0 atau 8.4).
2. Template **Free tier** (atau Dev/Test), instance class **db.t3.micro** atau **db.t4g.micro**, Single-AZ.
3. Isi Master username (contoh: `admin`) dan password. Catat keduanya.
4. Connectivity: **Public access = No**, VPC security group = `pawtopia-db-sg`.
5. Additional configuration: Initial database name = `pawtopia` (opsional, script `db:init` juga bisa membuatnya).
6. Setelah status **Available**, salin **Endpoint** dari tab Connectivity & security.

### 7.3 Web Server (2 instance EC2)

1. EC2 > Launch instance, **jumlah 2**, AMI **Amazon Linux 2023**, tipe **t3.micro**, Security Group `pawtopia-web-sg`. Usahakan kedua instance di Availability Zone berbeda.
2. SSH ke tiap instance, lalu jalankan:

```bash
sudo dnf install -y git nginx nodejs22 nodejs22-npm
node -v

git clone https://github.com/farisyalucy/TUBESCCKEL6.git
cd TUBESCCKEL6/backend
npm ci --omit=dev
cp .env.example .env
nano .env
```

3. Isi `.env` (sama persis di kedua instance):

```
NODE_ENV=production
DB_HOST=<endpoint RDS>
DB_USER=admin
DB_PASSWORD=<password RDS>
DB_NAME=pawtopia
DB_SSL=true
```

4. **Hanya di salah satu instance**, buat tabel dan data awal (cukup sekali karena database dipakai bersama):

```bash
npm run db:init
```

5. Pasang service supaya aplikasi jalan otomatis dan restart sendiri jika crash:

```bash
sudo cp deploy/pawtopia.service /etc/systemd/system/pawtopia.service
sudo systemctl daemon-reload
sudo systemctl enable --now pawtopia
sudo systemctl status pawtopia
curl http://localhost:3000/api/health
```

6. Pasang Nginx sebagai Web Server di depan Node.js:

```bash
sudo cp deploy/nginx-pawtopia.conf /etc/nginx/conf.d/pawtopia.conf
sudo nginx -t
sudo systemctl enable --now nginx
curl http://localhost/api/health
```

> Kalau memakai Ubuntu, ganti `User=ec2-user` dan path di `pawtopia.service` menjadi `ubuntu` dan `/home/ubuntu/...`, lalu salin config Nginx ke `/etc/nginx/sites-available/` dan aktifkan lewat `sites-enabled` (hapus config `default`).

### 7.4 Load Balancer (Application Load Balancer)

1. EC2 > Target Groups > Create: target type **Instances**, protocol **HTTP**, port **80**.
2. Health check path: **`/api/health`**, success code `200`. Supaya demo lebih cepat terlihat, interval bisa diisi 10 detik dan healthy threshold 2.
3. Register kedua instance EC2 ke target group.
4. EC2 > Load Balancers > Create **Application Load Balancer**: Internet-facing, pilih minimal 2 subnet (AZ berbeda), Security Group `pawtopia-alb-sg`, listener **HTTP:80** forward ke target group tadi.
5. Tunggu target berstatus **healthy**, lalu buka **DNS name** ALB di browser.

Biarkan fitur **stickiness** di target group dalam keadaan mati, supaya pembagian request ke kedua server terlihat saat demo.

### 7.5 Update kode setelah ada perubahan

Di tiap instance:

```bash
cd ~/TUBESCCKEL6 && git pull
cd backend && npm ci --omit=dev
sudo systemctl restart pawtopia
```

### 7.6 Biaya

ALB, RDS, dan EC2 dihitung per jam selama menyala, walaupun tidak ada yang membuka website. Nyalakan mendekati waktu demo, dan **hapus semua resource setelah presentasi selesai** (Load Balancer, Target Group, instance EC2, database RDS beserta snapshot-nya).

## 8. Demo Load Balancer

1. Buka DNS ALB lalu refresh beberapa kali. Di footer muncul tulisan **"Dilayani server ip-..."** yang berganti antara dua server.
2. Buka `http://<DNS ALB>/api/health` dan refresh. Field `server` bergantian.
3. Matikan salah satu instance (Stop instance). Setelah health check mendeteksi, ALB hanya mengirim request ke server yang masih hidup dan website tetap bisa dipakai.
4. Lakukan checkout, lalu tunjukkan di database bahwa kolom `served_by` di tabel `orders` mencatat server yang memproses.

## 9. Testing

Test otomatis memakai MySQL sungguhan dengan database terpisah `pawtopia_test` (dibuat ulang setiap test jalan), jadi data di database `pawtopia` aman. User database perlu izin membuat database tersebut.

```bash
npm test
```

Yang diuji: health check, katalog dan filter, newsletter, perhitungan harga dan ongkir, pengurangan stok, validasi data, stok kurang, produk tidak ada, anti pesanan dobel, checkout bersamaan untuk stok terakhir (hanya satu yang boleh berhasil), format error, dan penyajian frontend.

## 10. Troubleshooting

| Gejala | Penyebab dan solusi |
| --- | --- |
| `caching_sha2_password ... RSA public key` | RDS MySQL 8.4 memakai autentikasi caching_sha2_password. Set `DB_SSL=true` |
| `connect ETIMEDOUT` ke database | Security Group RDS belum mengizinkan port 3306 dari `pawtopia-web-sg`, atau `DB_HOST` salah |
| `Access denied for user` | `DB_USER` atau `DB_PASSWORD` salah |
| `Table ... doesn't exist` | Belum menjalankan `npm run db:init` |
| Target di ALB **unhealthy** | Cek `curl http://localhost/api/health` di EC2. Jika 503 berarti database tidak terhubung, jika gagal total cek `sudo systemctl status pawtopia nginx` |
| `502 Bad Gateway` dari Nginx | Aplikasi Node.js tidak jalan. Cek log: `sudo journalctl -u pawtopia -n 50` |
| Produk tidak muncul di website | Buka `/api/products` di browser untuk melihat pesan error dari backend |
