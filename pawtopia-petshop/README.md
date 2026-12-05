# Pawtopia — Pet Shop Website

Website toko hewan peliharaan dengan tampilan ceria ala Magic Spoon: gradien ungu neon, pastel lilac/aqua, tipografi Poppins tebal, kartu putih, dan foto kucing lucu di bagian header.

## Membuka website

Katalog produk, checkout, dan newsletter sekarang mengambil data dari backend, jadi website dijalankan lewat server backend (bukan dibuka langsung dari file `index.html`):

```powershell
cd backend
npm install
npm run db:init
npm start
```

Lalu buka `http://localhost:3000`. Panduan lengkap (konfigurasi database dan deploy ke AWS) ada di [`backend/README.md`](../backend/README.md).

Jika frontend di-hosting terpisah dari backend, ubah alamat API di `<meta name="pawtopia-api-base" content="/api">` pada `index.html`.

## Fitur

- Hero header dengan kolase kucing, review proof, pemilih paket Kucing/Anjing, dan CTA langganan.
- Katalog produk dimuat dari backend (`GET /api/products`), lengkap dengan status stok habis.
- Filter kategori produk (Semua, Kucing, Anjing, Makanan, Mainan, Grooming).
- Keranjang belanja interaktif: tambah produk, ubah jumlah, hapus item, subtotal, progres gratis ongkir, dan penyimpanan cart via `localStorage`.
- Checkout di dalam keranjang: form data pengiriman, ringkasan ongkir dan total, lalu pesanan disimpan ke database (`POST /api/orders`).
- Newsletter tersimpan ke database (`POST /api/newsletter`).
- Pencarian produk dengan overlay dan hasil instan.
- Accordion FAQ, validasi newsletter, toast feedback, dan menu mobile.
- Responsif untuk desktop, tablet, dan mobile.
- Animasi halus dengan dukungan `prefers-reduced-motion`.

## Struktur

```
pawtopia-petshop/
├── index.html
├── styles.css
├── script.js
└── assets/
    ├── cat-*.jpg
    ├── dog-golden.jpg
    ├── product-*.svg
    ├── pawtopia-box.svg
    └── favicon.svg
```

## Catatan

Checkout sudah terhubung ke backend dan pesanan tersimpan di database, tetapi belum memakai payment gateway (status pesanan awal `pending`). Foto kucing berasal dari Unsplash dan ilustrasi produk dibuat sebagai SVG lokal.
