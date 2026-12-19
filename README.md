# MASFERDBITCOIN // Bitcoin Terminal

> **Don't Trust. Verify.**  
> Platform eksplorasi blockchain Bitcoin publik berbasis web dalam satu file mandiri (`index.html`) bergaya **Satoshi Command Center**—ringan, responsif di semua perangkat, dan tanpa ketergantungan eksternal.

Live Demo: `https://masferdbtc.github.io/terminal/`

---

## Fitur Utama

### 1. Blockchain Explorer (`LIVE QUERY`)
- Cari berdasarkan **Block Height**, **Transaction ID (TXID)**, atau **Bitcoin Address**.
- Navigasi cepat antar blok (`← PREVIOUS BLOCK` / `NEXT BLOCK →`).
- **Block Inspector & Analytics**: total output, output standar, total fee, rata-rata fee/TX, rata-rata fee rate (`sat/vB`), ukuran/weight rata-rata, transaksi terbesar, dan paginasi `LOAD MORE TRANSACTIONS`.
- **Transaction Inspector**: detail input/output, ukuran (`B` & `vB`), fee, fee rate, deteksi transaksi Coinbase, dan status konfirmasi.
- **Address Inspector**: saldo & total diterima/dikirim (confirmed & unconfirmed) beserta riwayat transaksi berpaginasi.
- Shortcut keyboard **`/`** untuk langsung fokus ke kolom pencarian, tombol hapus (`×`), *quick chips* (`LATEST BLOCK`, `GENESIS #0`, `HALVING #840,000`, `BLOCK #210,000`), serta tombol **Salin** sekali klik dengan notifikasi *toast*.

### 2. Network Status & Live Telemetry
- Ringkasan live di hero (`TIP HEIGHT`, `FASTEST FEE`, `MEMPOOL TXS`, `API LATENCY`).
- Kartu `BLOCK HEIGHT`, `LATEST BLOCK HASH`, dan `API CONNECTION` lengkap dengan status (`CONNECTED`, `FALLBACK`, `STALE`, `ERROR`), nama provider, latensi (`ms`), dan status cache (`HIT` / `MISS`).

### 3. Bitcoin Halving Radar
- Kalkulasi otomatis menuju blok halving berikutnya (`210,000` blok/epoch) berdasarkan tinggi blok terbaru.
- Menampilkan epoch (`EPOCH 5 → 6`), progress bar, sisa blok, persentase selesai, estimasi waktu (asumsi rata-rata 10 menit/blok), dan next block subsidy.

### 4. Latest Blocks Feed
- Tabel 10 blok terbaru dengan tinggi blok yang bisa diklik langsung ke Explorer, hash ringkas + tombol salin, waktu absolut & relatif (`2m lalu`), serta badge jumlah transaksi.

### 5. Mempool Monitor & Analytics
- Statistik mempool live: jumlah transaksi belum terkonfirmasi, ukuran virtual (`MB` & `vB`), dan total fee yang dilaporkan API.
- Estimasi fee 3 prioritas: **High** (blok berikutnya), **Medium** (±30 menit), dan **Low** (±60 menit).
- Daftar sampel transaksi terbaru yang belum terkonfirmasi.
- **Mempool Analytics**:
  - **Fee Rate Distribution** (histogram berdasarkan virtual size `vB`).
  - **Mempool Density** (jumlah TX, total vSize, rata-rata vSize/TX, total fee).
  - **Fee Pressure** (indikator `LOW`, `MODERATE`, `HIGH`, `VERY HIGH`).
  - **Mempool Activity** (grafik SVG *area + line* live, hingga 60 sampel dengan interval ±20 detik).

### 6. Optimasi Performa & UX
- **Single-file architecture**: seluruh HTML, CSS, SVG ikon, dan JavaScript tergabung di `index.html` (0 ms *render-blocking* tanpa library/font eksternal).
- **1 request `/blocks` terpadu**: mengisi tinggi blok tip, hash terbaru, tabel blok, sekaligus Halving Radar.
- **Cache lokal (`localStorage`)**: tampilan instan saat reload (*stale-while-revalidate*).
- **Pencarian paralel (`Promise.allSettled`)**: detail blok/alamat dan transaksi dimuat bersamaan.
- **Smart polling & Matrix rAF**: auto-refresh (60 detik blok, 20 detik mempool) dan animasi Matrix (`requestAnimationFrame` ~15 FPS) otomatis berhenti saat tab disembunyikan.
- **Tombol `FX ON/OFF`**: pengguna dapat mematikan efek Matrix kapan saja (preferensi disimpan di `localStorage`) dan otomatis menghormati `prefers-reduced-motion`.
- **Responsif**: navigasi sticky di desktop dengan *scroll spy* dan *floating bottom dock* di mobile.

---

## Arsitektur API & Fallback

Website mengambil data menggunakan sistem **multi-endpoint fallback** dengan timeout **10 detik**:

1. **Primary (Cloudflare Worker):** `https://masferd-btc-api.yeseetoy.workers.dev`  
   Menyediakan validasi endpoint (*allowlist*), CORS, header transparansi sumber (`X-Masferd-Provider`, `X-Masferd-Cache`, `X-Masferd-Response-Time-Ms`), dan **Edge Caching** (`caches.default`):
   - Mempool & fee (`/mempool`, `/mempool/recent`, `/v1/fees/recommended`): `15s`
   - Tip & latest blocks (`/blocks`, `/blocks/tip/height`): `30s`
   - Address & TX (`/address/...`, `/tx/...`): `20s`
   - Block height (`/block-height/...`): `5 menit`
   - Detail blok immutable (`/block/{hash}...`): `1 jam`
2. **Fallback 1:** `https://mempool.space/api`
3. **Fallback 2:** `https://blockstream.info/api` (kecuali `/v1/fees/recommended` yang khusus Mempool.space)

---

## Cara Menjalankan & Deploy

### Lokal
Cukup buka file `index.html` langsung di browser modern, atau jalankan server statis sederhana:

```bash
python3 -m http.server 8000
