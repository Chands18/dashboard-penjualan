# Dashboard penjualan dari Infor LN

Dashboard web yang menampilkan data penjualan Infor LN lewat Data Lake di Infor OS.

**Demo dengan data contoh:** https://dashboard-penjualan-demo.pages.dev

> Proyek ini masih tahap uji coba. Semua nama dan angka di demo adalah rekaan. Cocokkan hasilnya dengan laporan LN sebelum dipakai untuk mengambil keputusan.

## Yang ditampilkan

- Omzet dibanding target, per bulan atau per kuartal
- Order masuk dan status pengirimannya
- Omzet per kantor penjualan, produk, dan pelanggan
- Piutang menurut lama lewat jatuh tempo
- Hal yang perlu perhatian, misalnya order yang terlambat dikirim
- Ekspor CSV

## Cara kerja

```
Infor LN → Data Lake → Compass API → server.py → browser
```

`server.py` berjalan di komputer sendiri dan menyimpan kunci API, sehingga kunci tidak pernah sampai ke browser. Tanpa server, halaman memakai data contoh dengan struktur tabel LN yang sama.

## Menjalankan

### Data contoh

Buka `index.html` di browser. Tidak ada yang perlu dipasang.

### Data dari Infor

Yang diperlukan:

- Python 3, tanpa pustaka tambahan
- File `.ionapi` dari Infor OS API Gateway, bertipe Backend Service dan memiliki service account
- Tabel LN yang sudah direplikasi ke Data Lake

Tes koneksinya dulu, lalu jalankan server:

```
python3 tes-koneksi.py ~/lokasi/"nama file.ionapi"
python3 server.py ~/lokasi/"nama file.ionapi"
```

Buka http://127.0.0.1:8765. Tekan `Ctrl+C` di terminal untuk berhenti.

Program menolak tenant yang namanya berakhiran `_PRD`.

## Tabel LN yang dipakai

| Data | Tabel |
|---|---|
| Order | `tdsls400`, `tdsls401` |
| Invoice | `cisli305`, `cisli310` |
| Piutang | `tfacr200` |
| Nama pelanggan dan barang | `tccom100`, `tcibd001`, `tcmcs023` |
| Nama kantor, wilayah, dan kanal | `tcmcs065`, `tcmcs045`, `tcmcs066` |

## Aturan hitung

- **Omzet** adalah nilai invoice dari order penjualan yang sudah dicetak atau dibukukan, termasuk pajak dan dikurangi nota kredit.
- **Order rupiah** ditambah PPN 11%. Order USD tidak kena PPN.
- **USD** diubah ke rupiah dengan kurs tetap, yang diatur di `KURS` pada `ln-map.js`.
- **Target** diisi di halaman Atur target dan tersimpan di browser.

Aturan ini mengikuti satu perusahaan. Sesuaikan `ln-map.js` untuk perusahaan lain. Asumsi yang belum dipastikan ditandai `CEK`.

## File

| File | Isi |
|---|---|
| `index.html`, `style.css`, `app.js` | Halaman dan tampilannya |
| `data.js` | Memilih sumber data |
| `ln-map.js` | Menerjemahkan kolom LN menjadi angka dashboard |
| `ln-dummy.js` | Data contoh |
| `server.py`, `infor.py` | Server lokal dan penghubung ke Compass API |
| `tes-koneksi.py` | Tes kunci dan koneksi |
| `daftar-objek.py` | Mendaftar tabel di Data Lake beserta jumlah baris dan kolomnya |

## Keamanan

- Simpan file `.ionapi` di luar folder ini dan jangan pernah mengunggahnya.
- Server hanya bisa dibuka dari komputer yang menjalankannya, dan tidak memiliki login. Jangan membukanya ke jaringan.
- Data penjualan disimpan di memori dan tidak ditulis ke file oleh server. File hasil Ekspor CSV berisi data asli, jadi simpan dengan hati-hati.

Proyek pribadi, tidak berafiliasi dengan Infor.
