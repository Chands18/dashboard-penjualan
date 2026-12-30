/* Mengubah baris tabel Infor LN menjadi bentuk yang dipakai dashboard.
   Nama tabel dan kolom mengikuti skema Data Catalog (LN_tdsls400, LN_tdsls401, LN_cisli305, LN_cisli310, LN_tfacr200).
   Saat data asli dipakai, bagian ini tetap sama selama kolomnya sama.

   Asumsi yang harus dicek dengan data asli ditandai CEK. */
const LnMap = {
  PPN: 0.11,                 // tarif efektif, hanya dipakai untuk order rupiah yang belum termasuk PPN
  KURS: { IDR: 1, USD: 16500 },   // kurs tetap ke rupiah, ditentukan pemilik project 29-12-2026
  JAM: 7,                    // tanggal LN disimpan dalam UTC, dashboard memakai WIB

  // Tanggal kosong di LN dapat muncul sebagai null atau tahun yang sangat lama
  date(v) {
    if (!v) return null;
    const t = new Date(new Date(v).getTime() + this.JAM * 36e5);
    return t.getUTCFullYear() < 1980 ? null : t.toISOString().slice(0, 10);
  },

  /* tables:  { tdsls400, tdsls401, cisli305, cisli310, tfacr200 }, masing-masing daftar baris
     masters: { customers, items, offices, areas, channels }, masing-masing { kode: { name, group? } } */
  toDashboard(tables, masters) {
    const name = (list, code) => masters[list][String(code ?? '').trim()]?.name ?? (String(code ?? '').trim() || 'Tidak diisi');
    const group = code => masters.items[String(code ?? '').trim()]?.group ?? 'Tanpa grup';
    const key = (...v) => v.join('|');

    const heads = new Map(tables.tdsls400.filter(h => h.clyn !== 1 && h.hdst_kw !== 'tdsls.hdst.cancelled').map(h => [key(h.compnr, h.orno), h]));
    const invHeads = new Map(tables.cisli305.map(h => [key(h.compnr, h.sfcp, h.tran, h.idoc), h]));
    const lines = new Map(), notes = [];
    let noRate = 0;

    // Order: satu baris per posisi order. CEK: sqnb 0 dianggap baris utama, sqnb lain rincian atau sisa pengirimannya.
    const orders = [];
    for (const l of tables.tdsls401) {
      const h = heads.get(key(l.compnr, l.orno));
      if (!h || l.clyn === 1 || l.sqnb !== 0) continue;
      const rate = this.KURS[h.ccur];
      if (!rate) { noRate++; continue; }
      const tax = h.ccur !== 'IDR' || h.cdf_incl === 1 ? 1 : 1 + this.PPN;   // order USD tidak kena PPN. CEK: cdf_incl 2 = belum termasuk PPN
      const o = { no: l.orno, line: l.pono, date: this.date(l.odat), customer: name('customers', l.ofbp), region: name('areas', h.creg),
        office: h.cofc, channel: name('channels', l.chan), item: name('items', l.item), group: group(l.item), qty: l.qoor,
        amount: Math.round(l.oamt * rate * tax), shipped: this.date(l.dldt), invoiced: null };
      lines.set(key(l.compnr, l.orno, l.pono), o); orders.push(o);
    }

    // Omzet: baris invoice yang sudah dicetak atau dibukukan, nilai bersih + PPN dalam mata uang invoice, dikali KURS.
    const doct = ['cisli.doct.invoice', 'cisli.doct.credit', 'cisli.doct.correction', 'cisli.doct.debit'];
    const stat = ['tcsli.stat.printed', 'tcsli.stat.posted'];
    const invoices = [];
    for (const l of tables.cisli310) {
      const h = invHeads.get(key(l.compnr, l.sfcp, l.tran, l.idoc));
      if (!h || !doct.includes(h.doct_kw) || !stat.includes(h.stat_kw) || l.srtp_kw !== 'tcsli.srtp.sales.order') continue;
      const o = lines.get(key(l.srcp, l.orno, l.pono)), date = this.date(h.idat);
      const rate = this.KURS[h.ccur];
      if (!date || !rate) { noRate++; continue; }
      if (o && h.doct_kw === 'cisli.doct.invoice') o.invoiced ??= date;
      invoices.push({ doc: l.tran + ' ' + l.idoc, date, customer: name('customers', l.ofbp), region: name('areas', l.creg), office: o?.office || l.cofc,
        channel: o?.channel ?? 'Tidak diisi', item: name('items', l.item), group: group(l.item), qty: l.dqua,
        amount: Math.round((l.amti + l.txai) * rate) });                          // nota kredit sudah bernilai negatif di LN (dicek di tenant uji, 29-12-2026)
    }
    // Piutang: baris induk invoice (docn 0) menyimpan sisa tagihannya, baris lain adalah pembayaran atau penyesuaian.
    // CEK: arti docn dan balc. Sebagai pengaman, sisa tagihan dibandingkan dengan jumlah semua barisnya.
    const receivables = [], totals = new Map(), offices = new Map(tables.cisli305.map(h => [key(h.sfcp, h.tran, h.idoc), h.cofc]));
    let differ = 0;
    for (const r of tables.tfacr200) { const k = key(r.compnr, r.ttyp, r.ninv, r.line); totals.set(k, (totals.get(k) ?? 0) + r.amnt); }
    for (const r of tables.tfacr200) {
      if (r.docn !== 0) continue;
      if (Math.abs(totals.get(key(r.compnr, r.ttyp, r.ninv, r.line)) - r.balc) >= 1) differ++;
      const date = this.date(r.docd), rate = this.KURS[r.ccur];
      if (!date || !rate) { if (r.balc) noRate++; continue; }
      const balance = Math.round(r.balc * rate);
      if (balance) receivables.push({ doc: r.ttyp + ' ' + r.ninv, date, due: this.date(r.dued) ?? date, customer: name('customers', r.itbp),
        office: name('offices', offices.get(key(r.compnr, r.ttyp, r.ninv))), amount: Math.round(r.amnt * rate), balance });
    }
    if (differ) notes.push(`${differ} invoice di tfacr200 sisa tagihannya berbeda dari jumlah transaksinya. Angka piutang perlu dicocokkan dengan laporan LN.`);
    if (noRate) notes.push(`${noRate} baris tidak dihitung karena mata uangnya belum punya kurs atau tanggalnya kosong.`);
    return { orders, invoices, receivables, notes };
  }
};
