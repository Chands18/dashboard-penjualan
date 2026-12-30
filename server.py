"""Server lokal dashboard: membaca data penjualan dari Data Lake Infor.

Pakai:  python3 server.py ~/lokasi/"nama file.ionapi"
Lalu buka http://127.0.0.1:8765 di browser. Tekan Ctrl+C untuk berhenti.

Hanya bisa dibuka dari komputer ini. Data disimpan di memori, tidak ditulis ke file."""
import json, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from infor import Compass, GagalInfor, baca_kunci

PORT = 8765
SIMPAN = 10 * 60  # detik, lama data di memori sebelum diambil ulang
FOLDER = Path(__file__).resolve().parent
# Hanya file ini yang boleh dibuka lewat browser
FILES = {'/': 'index.html', **{'/' + f: f for f in ('index.html', 'style.css', 'ln-dummy.js', 'ln-map.js', 'data.js', 'app.js')}}
JENIS = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript'}

# Tabel transaksi: (kolom angka, kolom teks). Compass dapat mengirim angka sebagai teks, jadi diubah di sini.
TABEL = {
    'tdsls400': ('compnr cdf_incl clyn', 'orno ofbp odat ccur cofc creg hdst_kw'),
    'tdsls401': ('compnr pono sqnb qoor oamt clyn', 'orno ofbp item odat chan dldt'),
    'cisli305': ('compnr sfcp idoc', 'tran doct_kw stat_kw idat ccur cofc'),
    'cisli310': ('compnr sfcp idoc srcp pono dqua amti txai', 'tran srtp_kw orno ofbp cofc creg item'),
    'tfacr200': ('compnr ninv line docn amnt balc', 'ttyp itbp ccur docd dued'),
}
# Kolom khusus perusahaan (cdf_) tidak ada di semua tenant. Jika ditolak, tabelnya dibaca ulang tanpa kolom ini.
KOLOM_KHUSUS = {'tdsls400': ('cdf_incl', 'semua order rupiah dianggap belum termasuk PPN')}
BOLEH_GAGAL = {'tfacr200': 'halaman Piutang kosong'}  # omzet dan order tetap tampil tanpa tabel ini
# Tabel nama: (tabel, kolom kode, kolom nama, kolom grup, batas baris). Jika gagal, dashboard menampilkan kode.
NAMA = {
    'customers': ('LN_tccom100', 'bpid', 'nama', None, 'WHERE bpid IN (SELECT ofbp FROM LN_tdsls401) OR bpid IN (SELECT itbp FROM LN_tfacr200)'),
    'items': ('LN_tcibd001', 'item', 'dsca', 'citg', 'WHERE item IN (SELECT item FROM LN_tdsls401)'),
    'groups': ('LN_tcmcs023', 'citg', 'dsca', None, ''),
    'offices': ('LN_tcmcs065', 'cwoc', 'dsca', None, ''),
    'areas': ('LN_tcmcs045', 'creg', 'dsca', None, ''),
    'channels': ('LN_tcmcs066', 'chan', 'dsca', None, ''),
}


def angka(v):
    return 0 if v is None or v == '' else float(v)


def teks(v):
    return '' if v is None else str(v).strip()


def ambil_tabel(compass, nama, catatan):
    num, txt = (k.split() for k in TABEL[nama])
    kolom, (khusus, akibat) = num + txt, KOLOM_KHUSUS.get(nama, (None, None))
    try:
        baris = compass.query(f"SELECT {', '.join(kolom)} FROM LN_{nama}")
    except GagalInfor:
        if not khusus:
            raise
        baris = compass.query(f"SELECT {', '.join(k for k in kolom if k != khusus)} FROM LN_{nama}")
        catatan.append(f'Kolom {khusus} tidak ada di LN_{nama}, jadi {akibat}.')
    return [{**{k: angka(b.get(k)) for k in num}, **{k: teks(b.get(k)) for k in txt}} for b in baris]


def ambil_nama(compass, jenis):
    tabel, kode, nama, grup, batas = NAMA[jenis]
    baris = compass.query(f"SELECT {', '.join(filter(None, (kode, nama, grup)))} FROM {tabel} {batas}".strip())
    return {teks(b.get(kode)): {'name': teks(b.get(nama)) or teks(b.get(kode)), 'group': teks(b.get(grup)) if grup else None}
            for b in baris if teks(b.get(kode))}


def ambil_semua(kunci):
    compass, catatan, master = Compass(kunci), [], {}
    with ThreadPoolExecutor(5) as pool:
        tabel = {n: pool.submit(ambil_tabel, compass, n, catatan) for n in TABEL}
        nama = {n: pool.submit(ambil_nama, compass, n) for n in NAMA}
        hasil = {}
        for n, f in tabel.items():
            try:
                hasil[n] = f.result()
            except GagalInfor as e:
                if n not in BOLEH_GAGAL:
                    raise GagalInfor(f'Tabel LN_{n}: {e}') from None
                hasil[n] = []
                catatan.append(f'LN_{n} tidak bisa dibaca, jadi {BOLEH_GAGAL[n]}.')
                print(f'  LN_{n}: GAGAL. {e}')
                continue
            print(f'  LN_{n}: {len(hasil[n])} baris')
        for n, f in nama.items():
            try:
                master[n] = f.result()
                print(f'  {NAMA[n][0]}: {len(master[n])} baris')
            except GagalInfor as e:  # nama tidak wajib, angka tetap benar tanpa nama
                master[n] = {}
                catatan.append(f'{NAMA[n][0]} tidak bisa dibaca, jadi dashboard menampilkan kodenya.')
                print(f'  {NAMA[n][0]}: GAGAL. {e}')
    grup = master.pop('groups')
    for i in master['items'].values():
        i['group'] = grup.get(i['group'], {}).get('name') or i['group'] or 'Tanpa grup'
    hari_ini = datetime.now(timezone(timedelta(hours=7))).date().isoformat()
    return json.dumps({'tenant': kunci['ti'], 'asOf': hari_ini, 'tables': hasil, 'masters': master, 'notes': catatan}).encode()


class Data:
    def __init__(self, kunci):
        self.kunci, self.isi, self.waktu, self.gembok = kunci, None, 0, threading.Lock()

    def ambil(self):
        with self.gembok:  # permintaan bersamaan cukup memanggil Infor sekali
            if self.isi is None or time.monotonic() - self.waktu > SIMPAN:
                print('Mengambil data dari Infor...')
                self.isi, self.waktu = ambil_semua(self.kunci), time.monotonic()
                print('Selesai.')
            return self.isi


class Halaman(BaseHTTPRequestHandler):
    data = None

    def kirim(self, kode, jenis, isi):
        self.send_response(kode)
        self.send_header('Content-Type', jenis + '; charset=utf-8')
        self.send_header('Content-Length', str(len(isi)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(isi)

    def do_GET(self):
        # Menolak situs lain yang mengarahkan nama domainnya ke komputer ini
        port = self.server.server_port
        if self.headers.get('Host') not in (f'127.0.0.1:{port}', f'localhost:{port}'):
            return self.kirim(403, 'text/plain', b'Ditolak')
        path = self.path.split('?')[0]
        if path == '/api/sales':
            try:
                return self.kirim(200, 'application/json', self.data.ambil())
            except Exception as e:  # browser harus selalu mendapat jawaban
                pesan = str(e) if isinstance(e, GagalInfor) else f'Kesalahan di server: {type(e).__name__}: {e}'
                print(pesan)
                return self.kirim(502, 'application/json', json.dumps({'error': pesan}).encode())
        if path not in FILES:
            return self.kirim(404, 'text/plain', b'Tidak ditemukan')
        berkas = FOLDER / FILES[path]
        self.kirim(200, JENIS[berkas.suffix], berkas.read_bytes())

    def log_message(self, *a):
        pass


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    try:
        kunci = baca_kunci(sys.argv[1])
    except GagalInfor as e:
        sys.exit(str(e))
    Halaman.data = Data(kunci)
    try:
        server = ThreadingHTTPServer(('127.0.0.1', PORT), Halaman)
    except OSError:
        sys.exit(f'Port {PORT} sedang dipakai. Mungkin server ini sudah berjalan di terminal lain.')
    print(f"Tenant: {kunci['ti']}\nBuka http://127.0.0.1:{PORT}\nTekan Ctrl+C untuk berhenti.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nBerhenti.')


if __name__ == '__main__':
    main()
