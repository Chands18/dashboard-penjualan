/* Sumber data dashboard. Seluruh halaman hanya memanggil SalesData.load().

   Dibuka langsung dari file: data dummy berstruktur tabel LN (ln-dummy.js).
   Dibuka lewat server.py:    data Infor Data Lake dari /api/sales. Kunci .ionapi hanya dibaca server.
   Keduanya diterjemahkan oleh ln-map.js. Jangan menaruh kunci di file ini, karena terbaca di browser.

   Bentuk hasilnya:
   { sample, notes: [teks], asOf: 'YYYY-MM-DD', from: 'YYYY-MM' (awal pilihan periode terpanjang), channels: [nama], offices: [{ id, name, region }],
     orders:   [{ no, line, date, customer, region, office, channel, item, group, qty, amount, shipped, invoiced }],
     invoices: [{ doc, date, customer, region, office, channel, item, group, qty, amount }],
     receivables: [{ doc, date, due, customer, office, amount, balance }],
     targets:  [{ month: 'YYYY-MM', office, channel (hanya data dummy), amount }] }
   Semua nilai dalam rupiah, termasuk PPN. */
const SalesData = {
  load() { return ['127.0.0.1', 'localhost'].includes(location.hostname) ? this.live() : this.dummy(); },

  async live() {
    const r = await fetch('/api/sales'), d = await r.json();
    if (!r.ok) throw new Error(d.error);
    if (!d.tenant) throw new Error('Server masih versi lama. Tekan Ctrl+C di terminal, lalu jalankan server.py lagi.');
    const { orders, invoices, receivables, notes } = LnMap.toDashboard(d.tables, d.masters);
    const uniq = list => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'id'));
    const offices = uniq([...orders, ...invoices].map(o => o.office || '')).map(id => {
      const n = new Map();                       // wilayah kantor: wilayah yang paling sering muncul di ordernya
      for (const o of orders) if ((o.office || '') === id) n.set(o.region, (n.get(o.region) ?? 0) + 1);
      return { id, name: d.masters.offices[id]?.name ?? (id || 'Tidak diisi'), region: [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Tidak diisi' };
    });
    return { sample: false, tenant: d.tenant, notes: [...d.notes, ...notes], asOf: d.asOf, from: '2024-01', channels: uniq([...orders, ...invoices].map(o => o.channel)), orders, invoices, receivables, targets: this.targets(d.tenant), offices };
  },

  /* Target tidak ada di LN, jadi diisi di halaman Target dan disimpan di browser, terpisah per tenant:
     { kodeKantor: { 'YYYY-MM': rupiah } } */
  savedTargets(tenant) { try { return JSON.parse(localStorage.getItem('sales-targets-v1:' + tenant)) ?? {}; } catch { return {}; } },
  targets(tenant) { return Object.entries(this.savedTargets(tenant)).flatMap(([office, m]) => Object.entries(m).map(([month, amount]) => ({ month, office, amount }))); },
  saveTargets(tenant, all) { localStorage.setItem('sales-targets-v1:' + tenant, JSON.stringify(all)); },

  async dummy() {
    const dummy = makeLnDummy(), { orders, invoices, receivables } = LnMap.toDashboard(dummy.tables, dummy.masters);
    const channels = Object.values(dummy.masters.channels).map(c => c.name);
    return { sample: true, notes: [], asOf: dummy.asOf, from: orders.reduce((a, o) => o.date < a ? o.date : a, dummy.asOf).slice(0, 7), channels, orders, invoices, receivables, targets: makeDummyTargets(dummy, invoices, channels),
      offices: dummy.offices.map(o => ({ id: o.id, name: o.name, region: dummy.masters.areas[o.area].name })) };
  }
};
