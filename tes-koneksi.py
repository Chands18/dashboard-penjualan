"""Tes koneksi ke Data Lake Infor: menghitung jumlah baris LN_cisli305, lalu selesai.

Pakai:  python3 tes-koneksi.py ~/lokasi/"nama file.ionapi"

Tidak menampilkan kunci atau token, dan tidak menyimpan apa pun.
Simpan file .ionapi di luar folder project ini."""
import sys
from infor import Compass, GagalInfor, baca_kunci

if len(sys.argv) != 2:
    sys.exit(__doc__)
try:
    kunci = baca_kunci(sys.argv[1])
    print('Tenant:', kunci['ti'])
    compass = Compass(kunci)
    print('Token didapat')
    print('Hasil:', compass.query('SELECT COUNT(*) AS jumlah FROM LN_cisli305', maks=1))
    print('Koneksi berhasil.')
except GagalInfor as e:
    sys.exit(str(e))
