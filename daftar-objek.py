"""Mendaftar semua objek di Data Lake Infor: nama, jenis, jumlah baris, dan kolom tabel penjualan.

Pakai:  python3 daftar-objek.py ~/lokasi/"nama file.ionapi"

Hasilnya daftar-objek.csv di folder ini. Isinya hanya struktur, tanpa isi data:
untuk mengetahui kolom, satu baris dibaca lalu hanya nama kolomnya yang disimpan."""
import csv, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from infor import Compass, GagalInfor, baca_json, baca_kunci, panggil

# Tabel yang kolomnya ikut dicatat: penjualan, statistik penjualan, invoice, piutang, mitra bisnis, barang
KOLOM = ('LN_tdsls', 'LN_tdsmi', 'LN_cisli', 'LN_tfacr', 'LN_tccom', 'LN_tcibd')
PER_QUERY = 20  # beberapa tabel dihitung dalam satu query supaya tidak melewati kuota 100 query per menit


def daftar(compass):
    galat = []
    for suite in ('DATAFABRIC', 'IONSERVICES'):  # yang kedua adalah alamat lama
        try:
            isi = baca_json('daftar objek', panggil('daftar objek', f'{compass.base}{suite}/datacatalog/v1/object/list', headers=compass.auth))
        except GagalInfor as e:
            galat.append(f'{suite}: {e}')
            continue
        if isinstance(isi, dict):  # daftar bisa dibungkus dalam satu kolom
            isi = next((v for v in isi.values() if isinstance(v, list)), [])
        objek = {}
        for o in isi:
            nama = o if isinstance(o, str) else o.get('name') or o.get('objectName') or ''
            if nama:
                objek[nama] = '' if isinstance(o, str) else str(o.get('type') or o.get('objectType') or '')
        if objek:
            return objek
        galat.append(f'{suite}: bentuk jawaban tidak dikenal')
    raise GagalInfor('Daftar objek tidak bisa diambil.\n' + '\n'.join(galat))


def hitung(compass, nama):
    """Jumlah baris per tabel. Jika satu tabel gagal, kelompoknya dibelah sampai ketemu yang gagal."""
    sql = ' UNION ALL '.join(f"SELECT '{n}' AS tabel, COUNT(*) AS jumlah FROM {n}" for n in nama)
    try:
        return {b['tabel']: int(float(b['jumlah'])) for b in compass.query(sql)}
    except GagalInfor:
        if len(nama) == 1:
            return {nama[0]: None}
        t = len(nama) // 2
        return {**hitung(compass, nama[:t]), **hitung(compass, nama[t:])}


def kolom(compass, nama):
    try:
        baris = compass.query(f'SELECT * FROM {nama}', maks=1)
        return nama, ' '.join(baris[0]) if baris else ''
    except GagalInfor:
        return nama, ''


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    try:
        compass = Compass(baca_kunci(sys.argv[1]))
        objek = daftar(compass)
    except GagalInfor as e:
        sys.exit(str(e))
    print(f'{len(objek)} objek ditemukan. Menghitung baris tabel LN...')
    ln = sorted(n for n in objek if re.fullmatch(r'LN_\w+', n, re.ASCII))
    jumlah = {}
    with ThreadPoolExecutor(4) as pool:
        kelompok = [ln[i:i + PER_QUERY] for i in range(0, len(ln), PER_QUERY)]
        for i, h in enumerate(pool.map(lambda k: hitung(compass, k), kelompok), 1):
            jumlah.update(h)
            print(f'  {i}/{len(kelompok)} kelompok')
        perlu = [n for n in ln if n.startswith(KOLOM) and jumlah.get(n)]
        print(f'Membaca nama kolom {len(perlu)} tabel penjualan...')
        nama_kolom = dict(pool.map(lambda n: kolom(compass, n), perlu))
    tujuan = Path(__file__).resolve().parent / 'daftar-objek.csv'
    with open(tujuan, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(['objek', 'jenis', 'jumlah_baris', 'kolom'])
        for n in sorted(objek):
            j = jumlah.get(n)
            w.writerow([n, objek[n], ('gagal' if n in jumlah else '') if j is None else j, nama_kolom.get(n, '')])
    isi = sum(1 for v in jumlah.values() if v)
    print(f'Selesai: {len(ln)} tabel LN, {isi} berisi data, {sum(v is None for v in jumlah.values())} gagal dibaca.\nHasil: {tujuan}')


if __name__ == '__main__':
    main()
