# Dashboard penjualan

Dashboard penjualan pribadi. Bahasa antarmuka dan komentar kode: Indonesia. Jawab dalam bahasa Indonesia jika ditanya dalam bahasa Indonesia.

## Menjalankan
HTML, CSS, dan JavaScript biasa, tanpa build dan tanpa dependensi. Buka `index.html` di browser untuk data dummy.

Untuk data tenant uji Infor: `python3 server.py ~/lokasi/"nama file.ionapi"`, lalu buka http://127.0.0.1:8765. Hanya memakai pustaka bawaan Python.

## File
- `index.html`: kerangka halaman. Urutan script penting: `ln-dummy.js`, `ln-map.js`, `data.js`, `app.js`.
- `style.css`: tampilan.
- `app.js`: logika halaman.
- `data.js`: satu-satunya pintu data, `SalesData.load()`. Bentuk hasilnya dijelaskan di bagian atas file.
- `ln-dummy.js`: data dummy berstruktur tabel Infor LN `tdsls400`, `tdsls401`, `cisli305`, `cisli310`, `tfacr200`.
- `ln-map.js`: menerjemahkan kolom LN menjadi angka dashboard, termasuk mengubah mata uang ke rupiah. Asumsi yang belum dicek dengan data asli ditandai `CEK`.
- `infor.py`: penghubung ke Data Lake lewat Compass v2. Menolak tenant `_PRD`.
- `server.py`: server lokal yang melayani halaman dan `/api/sales`.
- `tes-koneksi.py`: tes kunci dan koneksi.
- `daftar-objek.py`: mendaftar objek Data Lake ke `daftar-objek.csv` (nama, jumlah baris, kolom; tanpa isi data).

Target penjualan diisi di halaman `#target` (hanya mode server) dan disimpan di localStorage browser, terpisah per tenant.

## Aturan
- Pakai data dummy saja. Jangan menghubungkan ke Infor LN atau Data Lake sampai pemilik project memintanya secara jelas.
- Jangan menyimpan kunci `.ionapi`, kata sandi, atau data penjualan asli di folder ini.
- Pertahankan nama tabel dan kolom LN sesuai skema asli.
- Omzet dihitung dari invoice, dalam rupiah, termasuk PPN.
- Nilai USD memakai kurs tetap `LnMap.KURS.USD` (16.500). Order USD tidak kena PPN.
