/* Data dummy dengan struktur tabel Infor LN. Semua nama dan nilai rekaan, dan selalu sama setiap kali dibuka.
   Kolomnya hanya yang dibutuhkan dashboard; nama, tipe, dan kode enum mengikuti skema asli. */
function makeLnDummy() {
  let seed = 20261223;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (list, w) => { let r = rnd() * list.reduce((s, x) => s + w(x), 0);
    for (const x of list) if ((r -= w(x)) <= 0) return x; return list[list.length - 1]; };
  const asOf = '2026-12-23', end = Date.UTC(2026, 11, 23), DAY = 864e5;
  const iso = t => new Date(t + 3 * 36e5).toISOString().slice(0, 19) + 'Z';      // pukul 10.00 WIB

  // w: bobot penjualan, g: pertumbuhan per bulan, t: seberapa berat targetnya
  const reps = [
    ['EMP001', 'Rina Maharani', 'JKT', 1.5, .012, 1.00], ['EMP002', 'Bagas Pratama', 'JKT', 1.25, .006, 1.04],
    ['EMP003', 'Dewi Anggraini', 'JBR', 1.15, .010, .97], ['EMP004', 'Yoga Saputra', 'JTG', .95, -.004, 1.12],
    ['EMP005', 'Intan Permata', 'JTM', 1.2, .009, 1.02], ['EMP006', 'Fajar Nugroho', 'SUM', .85, .004, 1.08],
    ['EMP007', 'Sari Wulandari', 'KAL', .6, .015, .95], ['EMP008', 'Hendra Wijaya', 'SUL', .55, -.010, 1.10]
  ].map(([id, name, area, w, g, t]) => ({ id, name, area, w, g, t }));
  const areas = { JKT: 'Jabodetabek', JBR: 'Jawa Barat', JTG: 'Jawa Tengah', JTM: 'Jawa Timur', SUM: 'Sumatera', KAL: 'Kalimantan', SUL: 'Sulawesi' };
  // Satu kantor penjualan per wilayah; t: seberapa berat targetnya
  const offices = [['S01', 'Kantor Jakarta', 'JKT', 1.02], ['S02', 'Kantor Bandung', 'JBR', .97], ['S03', 'Kantor Semarang', 'JTG', 1.12], ['S04', 'Kantor Surabaya', 'JTM', 1.02],
    ['S05', 'Kantor Medan', 'SUM', 1.08], ['S06', 'Kantor Balikpapan', 'KAL', .95], ['S07', 'Kantor Makassar', 'SUL', 1.10]].map(([id, name, area, t]) => ({ id, name, area, t }));
  const officeOf = area => offices.find(o => o.area === area).id;
  const channels = [['DST', 'Distributor', .46], ['PRJ', 'Proyek', .27], ['RTL', 'Ritel', .17], ['ONL', 'Online', .10]];
  const items = [
    ['PMP-001', 'Pompa sentrifugal 3 inci', 'Pompa', 38e6, 1.2, .004], ['PMP-002', 'Pompa submersible 2 HP', 'Pompa', 24e6, 1.3, .010], ['PMP-003', 'Pompa dosing', 'Pompa', 17e6, .7, -.002],
    ['MTR-001', 'Motor listrik 7,5 kW', 'Motor listrik', 21e6, 1.2, .006], ['MTR-002', 'Motor listrik 15 kW', 'Motor listrik', 36e6, .8, .008],
    ['VLV-001', 'Gate valve DN100', 'Katup', 6.5e6, 1.1, -.016], ['VLV-002', 'Butterfly valve DN150', 'Katup', 8.2e6, .9, .003], ['VLV-003', 'Check valve DN80', 'Katup', 4.1e6, .7, .004],
    ['PNL-001', 'Panel kontrol pompa', 'Panel', 29e6, .75, .018], ['PNL-002', 'Inverter 11 kW', 'Panel', 18e6, .7, .014],
    ['SPR-001', 'Mechanical seal kit', 'Suku cadang', 2.4e6, 1.2, .005], ['SPR-002', 'Bearing set', 'Suku cadang', 1.6e6, 1.0, .002]
  ].map(([code, name, group, price, w, g]) => ({ code, name, group, price, w, g }));
  const names = ['Arta Tirta', 'Bina Alir', 'Cahaya Teknindo', 'Delta Pompa', 'Esa Mekanika', 'Fortuna Pipa', 'Graha Hidro', 'Harapan Teknik',
    'Indo Katup', 'Jaya Fluida', 'Karya Listrindo', 'Lintas Mesin', 'Mitra Sumber Air', 'Nusa Industri', 'Optima Panel', 'Prima Tirtajaya',
    'Raya Konstruksi', 'Sentra Motor', 'Tunas Perkakas', 'Utama Irigasi', 'Varia Teknik', 'Wahana Proyek', 'Yasa Pompa', 'Zamrud Teknik',
    'Anugerah Mesin', 'Buana Pipa', 'Citra Hidrolik', 'Dwi Engineering', 'Eka Sarana', 'Gemilang Air', 'Hasta Karya', 'Inti Sarana Teknik'];
  const customers = names.map((n, i) => ({ code: 'BP' + String(i + 1).padStart(7, '0'), name: (i % 5 === 3 ? 'CV ' : 'PT ') + n, rep: reps[i % reps.length],
    chan: pick(channels, c => c[2])[0], w: .5 + rnd() * 1.4, g: i === 9 ? -.05 : i === 17 ? -.035 : (rnd() - .42) * .03 }));
  const season = [.86, .90, 1.02, .93, 1.0, 1.04, 1.06, 1.02, 1.07, 1.10, 1.13, 1.16];

  const T = { tdsls400: [], tdsls401: [], cisli305: [], cisli310: [] }, pending = [];
  let so = 4100;
  for (let m = -3; m < 24; m++) {                                                // order Okt 2024 s.d. Des 2026
    const y = 2025 + Math.floor(m / 12), mo = ((m % 12) + 12) % 12, days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    const count = Math.round(88 * season[mo] * (1 + .006 * m) * (.94 + rnd() * .12));
    const dates = Array.from({ length: count }, () => Date.UTC(y, mo, 1 + Math.floor(rnd() * days))).sort((a, b) => a - b);
    for (const date of dates) {
      const c = pick(customers, c => c.w * c.rep.w * Math.exp((c.g + c.rep.g) * m));
      const chan = rnd() < .8 ? c.chan : pick(channels, x => x[2])[0], n = rnd() < .55 ? 1 : rnd() < .7 ? 2 : 3;
      const total = { PRJ: 170e6, DST: 135e6, RTL: 80e6, ONL: 48e6 }[chan] * (.35 + rnd() * 1.3);
      const lag = rnd() < .035 ? 45 + rnd() * 40 : 3 + rnd() * 13, cancel = rnd() < .02, incl = chan === 'RTL' || chan === 'ONL' ? 1 : 2;
      const used = new Set(), ships = [];
      const orno = 'SO' + String(++so).padStart(7, '0');
      if (date > end) continue;
      let oamt = 0, open = false;
      for (let i = 0; i < n; i++) {
        const it = pick(items.filter(x => !used.has(x)), x => x.w * Math.exp(x.g * m)); used.add(it);
        const qoor = Math.max(1, Math.round(total / n / it.price)), pric = Math.round(it.price * (.94 + rnd() * .08) * (incl === 1 ? 1.11 : 1) / 1e3) * 1e3;
        const late = i && rnd() < .15 ? 6 : 0, ship = date + Math.round(lag + late) * DAY, done = !cancel && ship <= end;
        const inv = ship + Math.round(1 + rnd() * 6) * DAY, amount = qoor * pric;
        oamt += amount; open ||= !done;
        T.tdsls401.push({ compnr: 100, orno, pono: (i + 1) * 10, sqnb: 0, oltp: 1, oltp_kw: 'tdsls.oltp.total', ofbp: c.code, item: it.code, odat: iso(date),
          ddta: iso(date + 14 * DAY), qoor, qidl: done ? qoor : 0, pric, oamt: amount, chan, dldt: done ? iso(ship) : null, clyn: cancel ? 1 : 2, clyn_kw: cancel ? 'tcyesno.yes' : 'tcyesno.no' });
        if (done) { let s = ships.find(s => s.ship === ship); if (!s) ships.push(s = { ship, inv, orno, c, lines: [] }); s.lines.push({ pono: (i + 1) * 10, it, qty: qoor, net: Math.round(incl === 1 ? amount / 1.11 : amount) }); }
      }
      pending.push(...ships);
      T.tdsls400.push({ compnr: 100, orno, ofbp: c.code, odat: iso(date), ccur: 'IDR', rats_1: 1, ratf_1: 1, cofc: officeOf(c.rep.area), creg: c.rep.area, oamt,
        cdf_incl: incl, cdf_incl_kw: incl === 1 ? 'tdcdf______chk.yes' : 'tdcdf______chk.no', clyn: cancel ? 1 : 2, clyn_kw: cancel ? 'tcyesno.yes' : 'tcyesno.no',
        hdst: cancel ? 35 : open ? 20 : 30, hdst_kw: 'tdsls.hdst.' + (cancel ? 'cancelled' : open ? 'in.process' : 'closed') });
    }
  }
  // Satu invoice per pengiriman, ditambah beberapa nota kredit untuk retur
  for (const s of [...pending]) if (rnd() < .03) pending.push({ ...s, credit: true, inv: s.inv + Math.round(10 + rnd() * 20) * DAY,
    lines: s.lines.slice(0, 1).map(l => { const q = Math.max(1, Math.round(l.qty * (.15 + rnd() * .3))); return { ...l, qty: -q, net: -Math.round(l.net * q / l.qty) }; }) });
  pending.sort((a, b) => a.inv - b.inv);
  let doc = 26000000;
  for (const s of pending) {
    if (s.inv > end) continue;
    const head = { compnr: 100, sfcp: 100, tran: s.credit ? 'SCN' : 'SIN', idoc: ++doc }, tax = x => Math.round(x * .11), net = s.lines.reduce((a, l) => a + l.net, 0);
    const taxes = s.lines.reduce((a, l) => a + tax(l.net), 0);
    T.cisli305.push({ ...head, doct: s.credit ? 2 : 1, doct_kw: s.credit ? 'cisli.doct.credit' : 'cisli.doct.invoice', stat: 80, stat_kw: 'tcsli.stat.posted',
      idat: iso(s.inv), itbp: s.c.code, cofc: officeOf(s.c.rep.area), ccur: 'IDR', amti: net + taxes, amth_1: net + taxes, txai: taxes, txah_1: taxes });
    s.lines.forEach((l, i) => T.cisli310.push({ ...head, line: i + 1, srcp: 100, srtp: 40, srtp_kw: 'tcsli.srtp.sales.order', orno: s.orno, pono: l.pono, ofbp: s.c.code,
      cofc: officeOf(s.c.rep.area), creg: s.c.rep.area, item: l.it.code, dqua: l.qty, amti: l.net, amth_1: l.net, txai: tax(l.net), txah_1: tax(l.net) }));
  }
  // Piutang: jatuh tempo 30 hari, sebagian dibayar terlambat. Nota kredit dianggap sudah dipakai.
  T.tfacr200 = [];
  for (const h of T.cisli305) {
    const day = Date.parse(h.idat), slow = rnd() < .06 ? 40 + rnd() * 90 : 0, pay = day + Math.round(18 + rnd() * 16 + slow) * DAY, paid = h.amti < 0 || pay <= end;
    const row = { compnr: 100, ttyp: h.tran, ninv: h.idoc, line: 0, itbp: h.itbp, ccur: 'IDR' };
    T.tfacr200.push({ ...row, docn: 0, docd: h.idat, dued: iso(day + 30 * DAY), amnt: h.amti, amth_1: h.amti, balc: paid ? 0 : h.amti, balh_1: paid ? 0 : h.amti });
    if (paid) T.tfacr200.push({ ...row, docn: 1, docd: iso(Math.min(pay, end)), dued: null, amnt: -h.amti, amth_1: -h.amti, balc: 0, balh_1: 0 });
  }
  const byCode = (list, f) => Object.fromEntries(list.map(f));
  return { asOf, tables: T, season, offices,
    masters: { customers: byCode(customers, c => [c.code, { name: c.name }]), items: byCode(items, i => [i.code, { name: i.name, group: i.group }]),
      offices: byCode(offices, o => [o.id, { name: o.name }]), areas: byCode(Object.entries(areas), ([k, name]) => [k, { name }]), channels: byCode(channels, ([k, name]) => [k, { name }]) } };
}

// Target belum punya sumber di LN, jadi dibuat di sini: target tahunan per kantor, dibagi per bulan dan kanal
function makeDummyTargets(dummy, invoices, channels) {
  const out = [], total = dummy.season.reduce((a, b) => a + b);
  for (const y of ['2025', '2026']) for (const r of dummy.offices) {
    const mine = invoices.filter(i => i.office === r.id && i.date.startsWith(y)), sold = mine.reduce((s, i) => s + i.amount, 0);
    for (const channel of channels) {
      const part = mine.filter(i => i.channel === channel).reduce((s, i) => s + i.amount, 0) / sold;
      dummy.season.forEach((w, k) => out.push({ month: y + '-' + String(k + 1).padStart(2, '0'), office: r.id, channel, amount: Math.round(sold * 1.05 * r.t * part * w / total / 1e6) * 1e6 }));
    }
  }
  return out;
}
