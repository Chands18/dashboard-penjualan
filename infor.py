"""Penghubung ke Data Lake Infor lewat Compass v2. Dipakai oleh server.py, tes-koneksi.py, dan daftar-objek.py.
Hanya menjalankan SELECT. Kunci dan token tidak pernah ditampilkan atau disimpan."""
import base64, json, ssl, time
import urllib.error, urllib.parse, urllib.request
from pathlib import Path

BATAS_TUNGGU = 180   # detik per query
PER_HALAMAN = 10000  # Compass membatasi 100.000 baris atau 10 MB per halaman


class GagalInfor(Exception):
    pass


class TanpaRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # agar kunci dan token tidak terkirim ke alamat lain
        return None


def panggil(langkah, url, method='GET', data=None, headers=None):
    if not url.startswith('https://'):
        raise GagalInfor(f'Gagal di langkah "{langkah}": alamat di file .ionapi bukan https.')
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.build_opener(TanpaRedirect).open(req, timeout=60) as r:
            return r.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        isi = e.read().decode('utf-8', 'replace')[:500]
        raise GagalInfor(f'Gagal di langkah "{langkah}": HTTP {e.code}. Jawaban server: {isi}') from None
    except (urllib.error.URLError, TimeoutError) as e:
        sebab = getattr(e, 'reason', e)
        saran = ' Jalankan "Install Certificates.command" di folder Applications/Python 3.13.' if isinstance(sebab, ssl.SSLCertVerificationError) else ''
        raise GagalInfor(f'Gagal di langkah "{langkah}": {sebab}.{saran}') from None


def baca_json(langkah, teks):
    try:
        return json.loads(teks)
    except ValueError:
        raise GagalInfor(f'Gagal di langkah "{langkah}": jawaban server bukan JSON.') from None


def baca_kunci(lokasi):
    berkas = Path(lokasi).expanduser().resolve()
    if Path(__file__).resolve().parent in berkas.parents:
        raise GagalInfor('File .ionapi ada di dalam folder project. Pindahkan dulu ke luar folder ini.')
    try:
        k = json.loads(berkas.read_text(encoding='utf-8-sig'))
    except OSError as e:
        raise GagalInfor(f'File tidak bisa dibaca: {e.strerror}') from None
    except ValueError:
        raise GagalInfor('Isi file bukan format .ionapi yang benar.') from None
    kurang = [n for n in ('ti', 'ci', 'cs', 'iu', 'pu', 'ot', 'saak', 'sask') if not k.get(n)]
    if kurang:
        raise GagalInfor('Kolom ini tidak ada di file .ionapi: ' + ', '.join(kurang) +
                         '. Jika saak/sask yang kurang, unduh ulang dengan pilihan "Create Service Account".')
    if k['ti'].upper().endswith('_PRD'):
        raise GagalInfor('File ini untuk tenant produksi. Program ini baru boleh dipakai di tenant uji.')
    return k


class Compass:
    """Satu token untuk beberapa query. Buat objek baru setiap kali mengambil data."""

    def __init__(self, k):
        basic = base64.b64encode(f"{k['ci']}:{k['cs']}".encode()).decode()
        isi = urllib.parse.urlencode({'grant_type': 'password', 'username': k['saak'], 'password': k['sask']}).encode()
        jawab = baca_json('ambil token', panggil('ambil token', k['pu'].rstrip('/') + '/' + k['ot'].lstrip('/'), 'POST', isi,
                          {'Authorization': 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded'}))
        if not jawab.get('access_token'):
            raise GagalInfor('Gagal di langkah "ambil token": server tidak memberi token.')
        self.auth = {'Authorization': 'Bearer ' + jawab['access_token'], 'Accept': 'application/json'}
        self.base = f"{k['iu'].rstrip('/')}/{k['ti']}/"
        self.jobs = self.base + 'DATAFABRIC/compass/v2/jobs/'

    def query(self, sql, maks=None):
        """Menjalankan satu SELECT dan mengembalikan semua barisnya, atau paling banyak `maks` baris."""
        job = baca_json('kirim query', panggil('kirim query', self.jobs, 'POST', sql.encode(), {**self.auth, 'Content-Type': 'text/plain'}))
        qid = job.get('queryId') or job.get('queryID')
        if not qid:
            raise GagalInfor(f'Gagal di langkah "kirim query": tidak ada queryId. Kolom jawaban: {list(job)}')
        alamat, mulai = self.jobs + urllib.parse.quote(str(qid), safe=''), time.monotonic()
        while True:
            status = str(baca_json('cek status', panggil('cek status', alamat + '/status/', headers=self.auth)).get('status', '')).upper()
            if status == 'FINISHED':
                break
            if status in ('FAILED', 'CANCELED', 'CANCELLED'):
                # Alamat hasil berisi pesan error jika query gagal
                raise GagalInfor(f'Query berstatus {status}. Jawaban server: ' + panggil('baca pesan error', alamat + '/result/?offset=0&limit=1', headers=self.auth)[:500])
            if time.monotonic() - mulai > BATAS_TUNGGU:
                raise GagalInfor(f'Query belum selesai setelah {BATAS_TUNGGU} detik. Status terakhir: {status or "tidak ada"}')
            time.sleep(1.5)
        baris, limit = [], min(PER_HALAMAN, maks or PER_HALAMAN)
        while True:
            hal = baca_json('ambil hasil', panggil('ambil hasil', f'{alamat}/result/?offset={len(baris)}&limit={limit}', headers=self.auth) or '[]')
            if not isinstance(hal, list):
                raise GagalInfor('Gagal di langkah "ambil hasil": bentuk jawaban tidak dikenal.')
            baris += hal
            if len(hal) < limit or maks:
                return baris
