# Pawtopia — Pet Shop Website

Website toko hewan peliharaan dengan tampilan ceria ala Magic Spoon: gradien ungu neon, pastel lilac/aqua, tipografi Poppins tebal, kartu putih, dan foto kucing lucu di bagian header.

## Membuka website

Buka `index.html` langsung di browser (Chrome, Edge, Firefox, atau Safari). Tidak perlu build tool atau server.

Untuk pengalaman terbaik, jalankan server lokal sederhana dari folder ini:

```powershell
python -m http.server 8000
```

Lalu buka `http://localhost:8000`.

## Fitur

- Hero header dengan kolase kucing, review proof, pemilih paket Kucing/Anjing, dan CTA langganan.
- Filter kategori produk (Semua, Kucing, Anjing, Makanan, Mainan, Grooming).
- Keranjang belanja interaktif: tambah produk, ubah jumlah, hapus item, subtotal, progres gratis ongkir, dan penyimpanan cart via `localStorage`.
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

Tombol checkout masih berupa demo front-end. Untuk membuatnya live, hubungkan tombol `[data-checkout]` ke payment gateway atau backend toko. Foto kucing berasal dari Unsplash dan ilustrasi produk dibuat sebagai SVG lokal.
