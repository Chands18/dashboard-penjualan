{
const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);

/* ---------- Format ---------- */
const nf = (v, d = 0) => v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rp = v => Math.abs(v) >= 1e9 ? 'Rp ' + nf(v / 1e9, Math.abs(v) >= 1e11 ? 0 : 1) + ' M' : Math.abs(v) >= 1e6 ? 'Rp ' + nf(v / 1e6) + ' jt' : 'Rp ' + nf(v);
const pct = (v, d = 0) => nf(v * 100, d) + '%';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const monName = k => MON[+k.slice(5) - 1];
const day = s => +s.slice(8) + ' ' + monName(s.slice(0, 7)) + ' ' + s.slice(0, 4);
const delta = (now, prev) => {
  if (P.all) return '';                           // sejak awal data, tidak ada periode sebelumnya
  if (!prev) return '<span class="delta flat">Baru</span>';
  const d = Math.round((now / prev - 1) * 100);
  return `<span class="delta ${d > 0 ? 'up' : d < 0 ? 'down' : 'flat'}">${d > 0 ? '+' : ''}${nf(d)}% ${d > 0 ? '↗' : d < 0 ? '↙' : ''}</span>`;
};

/* ---------- Keadaan ---------- */
const KEY = 'sales-dashboard-v1';
const S = { months: 6, ch: '', office: '', mode: 'bar', hide: [], tables: [], scale: 1, q: '', status: '', page: 0, sort: {} };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) for (const k of ['months', 'ch', 'office', 'mode', 'hide', 'scale']) if (k in o) S[k] = o[k]; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ months: S.months, ch: S.ch, office: S.office, mode: S.mode, hide: S.hide, scale: S.scale })); } catch {} };
let D, P, exportTable = null;
const VIEWS = { dashboard: 'Dashboard', sales: 'Kantor penjualan', produk: 'Produk', pelanggan: 'Pelanggan', order: 'Order', piutang: 'Piutang', target: 'Target penjualan', sumber: 'Sumber data' };
const view = () => VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
const officeName = id => D.offices.find(r => r.id === id)?.name ?? id;

/* ---------- Perhitungan ---------- */
const shift = (iso, n) => {                       // geser n bulan, tanggal dipotong ke akhir bulan
  const [y, m, d] = iso.split('-').map(Number), t = new Date(y, m - 1 + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};
const quarter = k => k.slice(0, 5) + 'Q' + Math.ceil(+k.slice(5, 7) / 3);
function compute() {
  // S.months 0 = sejak D.from. Rentangnya panjang, jadi grafiknya per kuartal
  const to = D.asOf, all = !S.months, n = all ? (to.slice(0, 4) - D.from.slice(0, 4)) * 12 + (to.slice(5, 7) - D.from.slice(5)) + 1 : S.months, bucket = all ? quarter : k => k.slice(0, 7);
  const from = shift(to.slice(0, 8) + '01', 1 - n), pf = shift(from, -n), pt = shift(to, -n);
  const fits = o => (!S.ch || o.channel === S.ch) && (!S.office || o.office === S.office), sold = D.invoices.filter(fits), mine = D.orders.filter(fits);
  const keys = Array.from({ length: n }, (_, i) => shift(from, i).slice(0, 7));
  const inv = sold.filter(o => o.date >= from && o.date <= to), invP = all ? [] : sold.filter(o => o.date >= pf && o.date <= pt);
  const ord = mine.filter(o => o.date >= from && o.date <= to), ordP = all ? [] : mine.filter(o => o.date >= pf && o.date <= pt);
  const tg = D.targets.filter(t => t.month >= keys[0] && t.month <= keys.at(-1) && (!S.ch || t.channel === S.ch) && (!S.office || t.office === S.office)).map(t => ({ ...t, amount: t.amount * S.scale }));
  const byMonth = [...new Set(keys.map(bucket))].map(k => ({ k, name: all ? k.slice(5) : monName(k), short: all ? k.slice(5) : monName(k)[0], rev: sum(inv.filter(o => bucket(o.date) === k), o => o.amount),
    target: sum(tg.filter(t => bucket(t.month) === k), t => t.amount), intake: sum(ord.filter(o => bucket(o.date) === k), o => o.amount), live: k === bucket(to) }));
  return { all, from, to, inv, invP, ord, ordP, tg, byMonth, rev: sum(inv, o => o.amount), revP: sum(invP, o => o.amount), target: sum(tg, t => t.amount) };
}
const statusOf = o => o.invoiced ? 'Sudah ditagih' : o.shipped ? 'Terkirim, belum ditagih' : 'Belum dikirim';
const STATUS = ['Sudah ditagih', 'Terkirim, belum ditagih', 'Belum dikirim'];
const countOrders = list => new Set(list.map(o => o.no)).size;
// Status satu order mengikuti baris yang paling tertinggal
const orderStatus = list => { const m = new Map(); for (const o of list) m.set(o.no, Math.max(m.get(o.no) ?? 0, STATUS.indexOf(statusOf(o)))); return STATUS.map((_, i) => [...m.values()].filter(v => v === i).length); };
const age = o => Math.round((new Date(D.asOf) - new Date(o.date)) / 864e5);
function groupBy(field, seedKeys = []) {
  const m = new Map(seedKeys.map(k => [k, { key: k, rev: 0, prev: 0, qty: 0, docs: new Set(), last: '' }]));
  const at = o => m.get(o[field]) ?? m.set(o[field], { key: o[field], rev: 0, prev: 0, qty: 0, docs: new Set(), last: '', o }).get(o[field]);
  for (const o of P.inv) { const r = at(o); r.o = o; r.rev += o.amount; r.qty += o.qty; r.docs.add(o.doc); if (o.date > r.last) r.last = o.date; }
  for (const o of P.invP) { const r = at(o); r.o ??= o; r.prev += o.amount; }
  return [...m.values()].sort((a, b) => b.rev - a.rev);
}

/* ---------- Kartu dashboard ---------- */
const CARDS = {
  grup: { title: 'Grup produk teratas', icon: 'box' }, omzet: { title: 'Omzet dan target', icon: 'line', wide: 1 },
  status: { title: 'Status order', icon: 'cart' }, masuk: { title: 'Order masuk', icon: 'bar' }, perhatian: { title: 'Perlu perhatian', icon: 'alert', last: 1 }
};
const cardTable = {
  grup: () => ({ head: ['Grup produk', 'Omzet', 'Porsi'], rows: groupBy('group').map(g => [g.key, g.rev, pct(g.rev / P.rev || 0, 1)]) }),
  omzet: () => ({ head: [P.all ? 'Kuartal' : 'Bulan', 'Omzet', 'Target', 'Capaian'], rows: P.byMonth.map(m => [m.name + ' ' + m.k.slice(0, 4), m.rev, m.target, m.target ? pct(m.rev / m.target) : '-']) }),
  status: () => ({ head: ['Status', 'Order', 'Nilai baris'], rows: STATUS.map((s, i) => [s, nf(orderStatus(P.ord)[i]), sum(P.ord.filter(o => statusOf(o) === s), o => o.amount)]) }),
  masuk: () => ({ head: [P.all ? 'Kuartal' : 'Bulan', 'Order masuk'], rows: P.byMonth.map(m => [m.name + ' ' + m.k.slice(0, 4), m.intake]) })
};
const plainTable = t => `<div class="scroll" style="margin-top:14px"><table><thead><tr>${t.head.map((h, i) => `<th class="${i ? 'n' : ''}" style="height:38px">${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 'n' : ''}">${typeof c === 'number' ? rp(c) : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

const body = {
  grup() {
    const top = groupBy('group')[0];
    return `<div class="big">${rp(top?.rev || 0)}</div><div class="sub">${top ? delta(top.rev, top.prev) + `<span>${esc(top.key)}, ${pct(top.rev / P.rev || 0)} dari omzet</span>` : ''}</div>`;
  },
  omzet() {
    const best = [...P.byMonth].sort((a, b) => b.rev - a.rev)[0], cur = P.byMonth.at(-1);
    return `<div class="sales ${S.mode}"><div style="display:flex;flex-direction:column;gap:14px;justify-content:space-between"><div><div class="big">${rp(P.rev)}</div><div class="sub">${delta(P.rev, P.revP)}<span>${P.target ? `${pct(P.rev / P.target)} dari target ${rp(P.target)}` : !D.sample && S.ch ? 'Target tidak dibagi per kanal' : 'Target belum diisi'}</span></div></div>
      <p class="note">Tertinggi di ${best.name}${P.all ? ' ' + best.k.slice(0, 4) : ''}, ${rp(best.rev)}. ${P.all ? `${cur.name} ${cur.k.slice(0, 4)} masih berjalan` : `${cur.name} baru berjalan ${+P.to.slice(8)} hari`}.</p></div>
      <div class="plot" data-plot="omzet"></div></div><div class="legend"><span><i ${S.mode === 'line' ? 'class="ln"' : 'style="border-radius:9px"'}></i>Omzet</span><span><i class="ln"></i>Target</span></div>`;
  },
  status() {
    const open = P.ord.filter(o => !o.shipped);
    return `<div class="big">${rp(sum(open, o => o.amount))}</div><div class="sub"><span>Belum dikirim, dari ${nf(countOrders(open))} order</span></div>`;
  },
  masuk() {
    const now = sum(P.ord, o => o.amount), n = countOrders(P.ord);
    return `<div class="big">${rp(now)}</div><div class="sub">${delta(now, sum(P.ordP, o => o.amount))}<span>${nf(n)} order, rata-rata ${rp(n ? now / n : 0)}</span></div>`;
  },
  perhatian() {
    const list = attention();
    return `<div class="todo">${list.map((a, i) => `<button data-todo="${i}"><span><span class="tag ${a.c}">${a.tag}</span><strong>${esc(a.title)}</strong><small>${esc(a.text)}</small></span>${icon('go')}</button>`).join('') || '<p class="empty">Tidak ada yang menonjol pada pilihan ini.</p>'}</div>`;
  }
};
const daysLate = r => Math.round((new Date(D.asOf) - new Date(r.due)) / 864e5);
const AGING = [['Belum jatuh tempo', -Infinity, 0], ['1-30 hari', 1, 30], ['31-60 hari', 31, 60], ['61-90 hari', 61, 90], ['Lebih dari 90 hari', 91, Infinity]];
const agingOf = r => { const d = daysLate(r); return AGING.find(([, a, b]) => d >= a && d <= b)[0]; };
function attention() {
  const out = [];
  const offices = D.offices.filter(r => !S.office || r.id === S.office).map(r => { const rev = sum(P.inv.filter(o => o.office === r.id), o => o.amount), t = sum(P.tg.filter(t => t.office === r.id), t => t.amount); return { r, a: t ? rev / t : 1, gap: t - rev }; }).sort((a, b) => a.a - b.a);
  if (offices[0]?.a < .9) out.push({ tag: 'Kantor', c: 'b', title: `${offices[0].r.name} baru ${pct(offices[0].a)} dari target`, text: `Kurang ${rp(offices[0].gap)} pada periode ini`, go: () => { S.office = offices[0].r.id; go('dashboard'); } });
  const late = P.ord.filter(o => !o.shipped && age(o) > 30);
  if (late.length) out.push({ tag: 'Order', c: 'a', title: `${nf(countOrders(late))} order belum dikirim lebih dari 30 hari`, text: `Senilai ${rp(sum(late, o => o.amount))}`, go: () => { S.q = ''; S.status = 'late'; go('order'); } });
  const fall = f => groupBy(f).filter(g => g.prev > 0).sort((a, b) => (a.rev - a.prev) - (b.rev - b.prev))[0];
  const c = fall('customer');
  if (c && c.rev < c.prev * .8) out.push({ tag: 'Pelanggan', c: 'c', title: `Pembelian ${c.key} turun ${pct(1 - c.rev / c.prev)}`, text: `Dari ${rp(c.prev)} menjadi ${rp(c.rev)}`, go: () => { S.q = c.key; go('pelanggan'); } });
  const p = fall('item');
  if (p && p.rev < p.prev * .8) out.push({ tag: 'Produk', c: 'd', title: `Omzet ${p.key} turun ${pct(1 - p.rev / p.prev)}`, text: `Dari ${rp(p.prev)} menjadi ${rp(p.rev)}`, go: () => { S.q = p.key; go('produk'); } });
  const due = D.receivables.filter(r => daysLate(r) > 0), owed = sum(due, r => r.balance);
  if (owed > 0 && !S.ch && !S.office) out.push({ tag: 'Piutang', c: 'a', title: `${rp(owed)} piutang lewat jatuh tempo`, text: `Dari ${nf(due.length)} invoice`, go: () => { S.q = ''; S.status = ''; go('piutang'); } });
  return out;
}

function dashboard() {
  const shown = Object.keys(CARDS).filter(k => !S.hide.includes(k));
  exportTable = () => ({ name: P.all ? 'omzet-per-kuartal' : 'omzet-per-bulan', head: [P.all ? 'Kuartal' : 'Bulan', 'Omzet', 'Target', 'Order masuk'], rows: P.byMonth.map(m => [m.k, m.rev, Math.round(m.target), m.intake]) });
  $('view').innerHTML = shown.length ? `<div class="grid">${shown.map(k => {
    const c = CARDS[k], tab = S.tables.includes(k);
    const ctl = k === 'omzet' && !tab ? `<div class="seg" role="group" aria-label="Bentuk grafik"><button data-mode="line" aria-label="Grafik garis" aria-pressed="${S.mode === 'line'}">${icon('line')}</button><button data-mode="bar" aria-label="Grafik batang" aria-pressed="${S.mode === 'bar'}">${icon('bar')}</button></div>` : '';
    const inner = tab ? plainTable(cardTable[k]()) : body[k]() + ({ grup: 1, status: 1, masuk: 1 }[k] ? `<div class="plot" data-plot="${k}"></div>` : '') + (k === 'status' ? '<div class="legend"></div>' : '');
    return `<section class="card ${c.wide ? 'wide' : ''} ${c.last ? 'last' : ''}" data-card="${k}"><header>${icon(c.icon)}<h2>${c.title}</h2>${ctl}<div class="pop"><button class="dots" data-menu aria-label="Menu ${c.title}" aria-expanded="false">${icon('dots')}</button><div class="menu" hidden>${cardTable[k] ? `<button data-act="table">${tab ? 'Tampilkan grafik' : 'Tampilkan tabel'}</button>` : ''}<button data-act="hide">Sembunyikan</button></div></div></header>${inner}</section>`;
  }).join('')}</div>` : '<p class="empty">Semua widget disembunyikan. Pilih lagi lewat Atur widget.</p>';
  drawAll();
}

/* ---------- Grafik ---------- */
const plotObs = new ResizeObserver(() => drawAll());
function drawAll() {
  for (const el of document.querySelectorAll('[data-plot]')) {
    const w = el.clientWidth, h = el.clientHeight, id = el.dataset.plot + w + 'x' + h;
    if (!w || el.dataset.done === id) continue;
    el.dataset.done = id;
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="group" aria-label="${CARDS[el.dataset.plot].title}">${draw[el.dataset.plot](w, h, el)}</svg>`;
    if (el.dataset.plot === 'omzet' && S.mode === 'line') crosshair(el, w, h);
    plotObs.observe(el);
  }
  for (const i of document.querySelectorAll('[data-card=omzet] .legend i')) i.style.background = i.closest('span').textContent === 'Target' ? 'var(--mintline)' : 'var(--pri)';
}
const mark = (tip, inner, cls = '') => `<g class="m ${cls}" tabindex="0" role="img" aria-label="${esc(tip.replace(/\n/g, ', '))}" data-tip="${esc(tip)}">${inner}</g>`;
const topRound = (x, y, w, h, r) => { r = Math.min(r, w / 2, h); return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`; };
const nice = max => { const p = 10 ** Math.floor(Math.log10(max || 1)); for (const s of [1, 2, 3, 4, 6, 8, 10]) if (s * p >= max) return s * p; };
const lineGeo = (w, h) => { const top = nice(Math.max(1, ...P.byMonth.map(m => Math.max(m.rev, m.target)))), L = 52, R = 14, B = 28, n = P.byMonth.length;
  return { top, L, R, B, x: i => L + 14 + i * (w - L - R - 14) / Math.max(1, n - 1), y: v => 8 + (h - B - 8) * (1 - v / top) }; };
const draw = {
  grup(w, h) {
    const g = groupBy('group'), rows = g.slice(0, 3).map(x => [x.key, x.rev]);
    const rest = sum(g.slice(3), x => x.rev); if (rest) rows.push(['Lainnya', rest]);
    const max = Math.max(1, ...rows.map(r => r[1])), cw = w / rows.length, base = h - 26, fills = ['var(--pri)', 'var(--mint)', 'var(--pale)', 'url(#hatch)'];
    return rows.map(([name, v], i) => { const bh = (base - 34) * v / max, x = i * cw;
      return mark(`${name}: ${rp(v)} (${pct(v / P.rev || 0)})`, `<rect x="${x}" y="0" width="${cw}" height="${h}" fill="transparent"/><path class="gl" d="M${x + .5} 0V${base}"/><path d="${topRound(x + 1, base - bh, cw - 2, bh, 6)}" fill="${fills[i]}"/><text class="t1" x="${x + 10}" y="${base - bh - 10}" font-weight="500" style="font-size:16px">${pct(v / P.rev || 0)}</text><text x="${x + cw / 2}" y="${h - 4}" text-anchor="middle" ${name.length * 7 > cw ? `textLength="${cw - 6}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(name)}</text>`); }).join('');
  },
  omzet(w, h) {
    const ms = P.byMonth, n = ms.length;
    if (S.mode === 'line') {
      const G = lineGeo(w, h), pts = f => ms.map((m, i) => `${G.x(i).toFixed(1)} ${G.y(m[f]).toFixed(1)}`).join('L'), small = w / n < 40;
      return [0, 1, 2, 3, 4].map(t => { const v = G.top * t / 4; return `<path class="gl" d="M${G.L} ${G.y(v)}H${w}"/><text x="0" y="${G.y(v) + 5}">${v ? (v >= 1e9 ? (v / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M' : nf(v / 1e6) + ' jt') : 0}</text>`; }).join('')
        + `<path d="M${pts('rev')}L${G.x(n - 1)} ${G.y(0)}L${G.x(0)} ${G.y(0)}Z" fill="url(#fade)"/><path class="l2" d="M${pts('target')}"/><path class="l1" d="M${pts('rev')}"/>`
        + ms.map((m, i) => `<text x="${G.x(i)}" y="${h - 4}" text-anchor="middle">${small ? m.short : m.name}</text>`).join('') + '<g class="cross"></g>';
    }
    const cw = w / n, pw = Math.min(62, cw - (cw < 40 ? 4 : 10)), r = pw / 2, max = Math.max(1, ...ms.map(m => Math.max(m.rev, m.target))), base = h - pw - 2, room = base - r - 6, best = ms.reduce((a, b) => b.rev > a.rev ? b : a), tiny = pw < 40;
    return ms.map((m, i) => { const cx = i * cw + cw / 2, y = base - room * m.rev / max, ty = base - room * m.target / max;
      return mark(`${m.name} ${m.k.slice(0, 4)}${m.live ? ' (berjalan)' : ''}\nOmzet ${rp(m.rev)}\nTarget ${rp(m.target)}${m.target ? ` (${pct(m.rev / m.target)})` : ''}`,
        `<rect class="pillbg" x="${cx - r}" y="${y - r}" width="${pw}" height="${h - y + r - 2}" rx="${r}"/><path class="stem" d="M${cx} ${y + 10}V${base}"/><path class="tgt" d="M${cx - r * .45} ${ty}H${cx + r * .45}"/><circle class="dot" cx="${cx}" cy="${y}" r="5.500" stroke="var(--card)" stroke-width="2"/><circle class="knob" cx="${cx}" cy="${h - r - 2}" r="${r - 5}"/><text class="kt" x="${cx}" y="${h - r + 3}" text-anchor="middle">${tiny ? m.short : m.name}</text>`, m === best && m.rev ? 'on' : ''); }).join('');
  },
  masuk(w, h) {
    const ms = P.byMonth, cw = w / ms.length, bw = Math.min(40, cw * .72), base = h - 26, max = Math.max(1, ...ms.map(m => m.intake)), tiny = cw < 34;
    return `<g class="dimable">${ms.map((m, i) => { const x = i * cw + (cw - bw) / 2, bh = (base - 14) * m.intake / max;
      return mark(`${m.name} ${m.k.slice(0, 4)}${m.live ? ' (berjalan)' : ''}: ${rp(m.intake)}`, `<path d="${topRound(x, 0, bw, base, 7)}" fill="url(#hatch)"/><path class="col" d="${topRound(x, base - bh, bw, bh, 7)}"/><text x="${x + bw / 2}" y="${h - 4}" text-anchor="middle">${tiny ? m.short : m.name}</text>`); }).join('')}</g>`;
  },
  status(w, h, el) {
    const parts = orderStatus(P.ord), total = sum(parts, x => x), A0 = -200, SW = 220;
    const R = Math.min(w / 2 - 6, (h - 8) / 1.36), cx = w / 2, cy = R + 4, t = Math.max(16, R * .17), rm = R - t / 2;
    const at = (a, r) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
    const fill = ['var(--pri)', 'var(--mint)', 'var(--pale)']; let a = A0;
    const arcs = total ? parts.map((v, i) => { if (!v) return ''; const s = SW * v / total, b = a + .8, e = Math.max(b + .5, a + s - .8); a += s;
      return `<path class="arc" tabindex="0" role="img" aria-label="${STATUS[i]}, ${v} order" data-tip="${STATUS[i]}: ${nf(v)} order (${pct(v / total)})" d="M${at(b, rm)}A${rm} ${rm} 0 ${e - b > 180 ? 1 : 0} 1 ${at(e, rm)}" fill="none" stroke="${fill[i]}" stroke-width="${t}"/>`; }).join('') : `<path d="M${at(A0, rm)}A${rm} ${rm} 0 1 1 ${at(A0 + SW, rm)}" fill="none" stroke="var(--soft)" stroke-width="${t}"/>`;
    const ticks = Array.from({ length: 45 }, (_, i) => { const g = A0 + SW * i / 44; return `M${at(g, R - t - 6)}L${at(g, R - t - 15)}`; }).join('');
    el.nextElementSibling.innerHTML = STATUS.map((s, i) => `<span><i style="background:${fill[i]}"></i>${s}</span>`).join('');
    return `<path d="${ticks}" stroke="var(--line)" stroke-width="1.500"/><g class="arcs">${arcs}</g><text class="t1" x="${cx}" y="${cy + 2}" text-anchor="middle" font-weight="500" style="font-size:26px">${nf(total)}</text><text x="${cx}" y="${cy + 24}" text-anchor="middle">Total order</text>`;
  }
};
function crosshair(el, w, h) {
  const G = lineGeo(w, h), svg = el.firstElementChild, ms = P.byMonth; let at = ms.length - 1;
  svg.setAttribute('tabindex', '0'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Omzet dan target per bulan. Gunakan panah kiri dan kanan untuk membaca nilai.');
  const show = i => { at = i; const m = ms[i], x = G.x(i), box = svg.getBoundingClientRect();
    svg.querySelector('.cross').innerHTML = `<path d="M${x} 8V${G.y(0)}" stroke="var(--pri)"/>${[['target', 'var(--mintline)'], ['rev', 'var(--pri)']].map(([f, c]) => `<circle cx="${x}" cy="${G.y(m[f])}" r="5" fill="var(--card)" stroke="${c}" stroke-width="2.500"/>`).join('')}`;
    tip(`${m.name} ${m.k.slice(0, 4)}${m.live ? ' (berjalan)' : ''}\nOmzet ${rp(m.rev)}\nTarget ${rp(m.target)}${m.target ? ` (${pct(m.rev / m.target)})` : ''}`, box.left + x, box.top + Math.min(G.y(m.rev), G.y(m.target)) - 12); };
  const off = () => { svg.querySelector('.cross').innerHTML = ''; $('tip').hidden = true; };
  svg.addEventListener('pointermove', e => { const x = e.clientX - svg.getBoundingClientRect().left; show(ms.reduce((b, _, i) => Math.abs(G.x(i) - x) < Math.abs(G.x(b) - x) ? i : b, 0)); });
  svg.addEventListener('pointerleave', off); svg.addEventListener('blur', off); svg.addEventListener('focus', () => svg.matches(':focus-visible') && show(at));
  svg.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(ms.length - 1, at + d))); } });
}
function tip(text, x, y) {
  const t = $('tip'), [a, ...b] = text.split('\n'); t.textContent = '';
  t.append(Object.assign(document.createElement(b.length ? 'b' : 'span'), { textContent: a }), b.length ? '\n' + b.join('\n') : '');
  t.hidden = false; const r = t.getBoundingClientRect();
  t.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2)) + 'px';
  t.style.top = Math.max(8, y - r.height) + 'px';
}
const tipFor = e => { const m = e.target.closest?.('[data-tip]'); if (!m) return;
  const b = (m.querySelector('.dot, .col, path[fill]:not([fill^=url])') || m).getBoundingClientRect(); tip(m.dataset.tip, b.left + b.width / 2, b.top - 8); };
document.addEventListener('pointerover', tipFor); document.addEventListener('focusin', e => e.target.matches(':focus-visible') && tipFor(e));
for (const ev of ['pointerout', 'focusout']) document.addEventListener(ev, e => { if (e.target.closest?.('[data-tip]')) $('tip').hidden = true; });
addEventListener('scroll', () => $('tip').hidden = true, true);

/* ---------- Tabel ---------- */
function table(id, rows, cols, { size = 25, first } = {}) {
  const so = S.sort[id] ?? first, c = cols.find(c => c.k === so.k);
  rows = [...rows].sort((a, b) => { const x = a[c.k], y = b[c.k]; return (typeof x === 'string' ? x.localeCompare(y, 'id') : x - y) * so.d; });
  const pages = Math.max(1, Math.ceil(rows.length / size)); S.page = Math.min(S.page, pages - 1);
  exportTable = () => ({ name: id, head: cols.map(c => c.l), rows: rows.map(r => cols.map(c => c.csv ? c.csv(r) : r[c.k])) });
  return rows.length ? `<div class="scroll"><table class="stack"><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}" aria-sort="${c.k === so.k ? (so.d > 0 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${id}:${c.k}:${c.n ? -1 : 1}">${c.l}${c.k === so.k ? (so.d > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>${rows.slice(S.page * size, (S.page + 1) * size).map(r => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}" data-l="${c.l}">${c.h ? c.h(r) : esc(r[c.k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${pages > 1 ? `<div class="pager"><span>Halaman ${S.page + 1} dari ${pages}</span><button class="btn" data-page="-1" ${S.page ? '' : 'disabled'}>Sebelumnya</button><button class="btn" data-page="1" ${S.page < pages - 1 ? '' : 'disabled'}>Berikutnya</button></div>` : ''}`
    : '<p class="empty">Tidak ada data yang cocok. Ubah kata kunci atau filternya.</p>';
}
const money = (k, l) => ({ k, l, n: 1, h: r => rp(r[k]), csv: r => Math.round(r[k]) });
const change = { k: 'chg', l: 'Perubahan', n: 1, h: r => delta(r.rev, r.prev) || '-', csv: r => r.prev ? (r.rev / r.prev - 1).toFixed(3) : '' };
const share = { k: 'share', l: 'Porsi omzet', h: r => `<div class="meter"><i style="--v:${Math.min(100, r.share * 100)}%"></i><b>${pct(r.share, 1)}</b></div>`, csv: r => r.share.toFixed(4) };
const enrich = g => ({ ...g, share: P.rev ? g.rev / P.rev : 0, chg: g.prev ? g.rev / g.prev - 1 : 0 });
const searchBar = (ph, count, extra = '') => `<div class="tools"><input id="q" type="search" value="${esc(S.q)}" placeholder="${ph}" aria-label="${ph}">${extra}<span>${count}</span></div>`;
const has = (...v) => v.join(' ').toLowerCase().includes(S.q.trim().toLowerCase());

const pages = {
  dashboard,
  sales() {
    const rows = D.offices.filter(r => !S.office || r.id === S.office).map(r => { const g = groupBy('office', [r.id]).find(x => x.key === r.id), t = sum(P.tg.filter(t => t.office === r.id), t => t.amount);
      return { ...enrich(g), name: r.name, region: r.region, target: t, ach: t ? g.rev / t : 0, docsN: g.docs.size, avg: g.docs.size ? g.rev / g.docs.size : 0, id: r.id }; });
    $('view').innerHTML = `<div class="panel">${table('kantor-penjualan', rows, [
      { k: 'name', l: 'Kantor', h: r => `<span><button class="lk" data-office="${esc(r.id)}">${esc(r.name)}</button><small>${esc(r.region)}</small></span>` },
      { k: 'ach', l: 'Capaian target', h: r => `<div class="meter"><i style="--v:${Math.min(100, r.ach * 100)}%"></i><b>${r.target ? pct(r.ach) : '-'}</b></div>`, csv: r => r.target ? r.ach.toFixed(3) : '' },
      money('rev', 'Omzet'), money('target', 'Target'), change, { k: 'docsN', l: 'Invoice', n: 1, h: r => nf(r.docsN) }, money('avg', 'Rata-rata')], { first: { k: D.targets.length ? 'ach' : 'rev', d: -1 } })}</div>`;
  },
  produk() {
    const rows = groupBy('item').map(g => ({ ...enrich(g), group: g.o.group })).filter(r => has(r.key, r.group));
    $('view').innerHTML = `<div class="panel">${searchBar('Cari produk atau grup', nf(rows.length) + ' produk')}${table('produk', rows, [
      { k: 'key', l: 'Produk', h: r => `<span><button class="lk" data-find="${esc(r.key)}">${esc(r.key)}</button><small>${esc(r.group)}</small></span>` }, share, money('rev', 'Omzet'), change, { k: 'qty', l: 'Unit terjual', n: 1, h: r => nf(r.qty) }], { first: { k: 'rev', d: -1 } })}</div>`;
  },
  pelanggan() {
    const rows = groupBy('customer').map(g => ({ ...enrich(g), region: g.o.region, officeN: officeName(g.o.office) })).filter(r => has(r.key, r.region, r.officeN));
    $('view').innerHTML = `<div class="panel">${searchBar('Cari pelanggan, wilayah, kantor', nf(rows.length) + ' pelanggan')}${table('pelanggan', rows, [
      { k: 'key', l: 'Pelanggan', h: r => `<span><button class="lk" data-find="${esc(r.key)}">${esc(r.key)}</button><small>${esc(r.region)}</small></span>` }, share, money('rev', 'Omzet'), change, { k: 'officeN', l: 'Kantor' }, { k: 'last', l: 'Invoice terakhir', n: 1, h: r => r.last ? day(r.last) : '-' }], { first: { k: 'rev', d: -1 } })}</div>`;
  },
  order() {
    const rows = P.ord.filter(o => (!S.status || (S.status === 'late' ? !o.shipped && age(o) > 30 : statusOf(o) === S.status)) && has(o.no, o.customer, o.item, officeName(o.office))).map(o => ({ ...o, st: statusOf(o), officeN: officeName(o.office) }));
    const opts = [['', 'Semua status'], ...STATUS.map(s => [s, s]), ['late', 'Belum dikirim > 30 hari']];
    $('view').innerHTML = `<div class="panel">${searchBar('Cari no. order, pelanggan, produk', `${nf(countOrders(rows))} order, ${nf(rows.length)} baris, ${rp(sum(rows, o => o.amount))}`, `<select id="fStatus" aria-label="Status">${opts.map(([v, l]) => `<option value="${v}" ${v === S.status ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}${table('order', rows, [
      { k: 'no', l: 'No. order', h: r => `<span><strong style="font-weight:500">${esc(r.no)}</strong><small>Baris ${esc(r.line)}</small></span>`, csv: r => r.no + '/' + r.line }, { k: 'date', l: 'Tanggal', h: r => day(r.date) }, { k: 'customer', l: 'Pelanggan' }, { k: 'item', l: 'Produk' }, { k: 'officeN', l: 'Kantor' }, { k: 'channel', l: 'Kanal' },
      { k: 'st', l: 'Status', h: r => `<span class="tag ${r.invoiced ? 'd' : r.shipped ? 'c' : 'a'}">${r.st}</span>` }, money('amount', 'Nilai')], { first: { k: 'date', d: -1 } })}</div>`;
  },
  piutang() {
    const all = D.receivables.map(r => ({ ...r, late: daysLate(r), age: agingOf(r) })), total = sum(all, r => r.balance), due = sum(all.filter(r => r.late > 0), r => r.balance);
    const rows = all.filter(r => (!S.status || r.age === S.status) && has(r.doc, r.customer, r.office));
    const aging = AGING.map(([k]) => { const l = all.filter(r => r.age === k), v = sum(l, r => r.balance); return `<tr><td data-l="Umur">${k}</td><td data-l="Porsi"><div class="meter"><i style="--v:${total > 0 ? Math.max(0, Math.min(100, v / total * 100)) : 0}%"></i><b>${total > 0 ? pct(v / total) : '-'}</b></div></td><td class="n" data-l="Invoice">${nf(l.length)}</td><td class="n" data-l="Sisa tagihan">${rp(v)}</td></tr>`; }).join('');
    $('view').innerHTML = `<div class="panel" style="margin-bottom:10px"><div class="big">${rp(total)}</div><div class="sub"><span>Belum dibayar per ${day(D.asOf)}, ${rp(due)} sudah lewat jatuh tempo</span></div>
      <div class="scroll" style="margin-top:14px"><table class="stack"><thead><tr><th style="height:38px">Lewat jatuh tempo</th><th>Porsi</th><th class="n">Invoice</th><th class="n">Sisa tagihan</th></tr></thead><tbody>${aging}</tbody></table></div></div>
      <div class="panel">${searchBar('Cari no. invoice, pelanggan, kantor', `${nf(rows.length)} invoice, ${rp(sum(rows, r => r.balance))}`, `<select id="fStatus" aria-label="Umur piutang"><option value="">Semua umur</option>${AGING.map(([k]) => `<option ${k === S.status ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}${table('piutang', rows, [
      { k: 'doc', l: 'Invoice', h: r => `<span><strong style="font-weight:500">${esc(r.doc)}</strong><small>${day(r.date)}</small></span>` }, { k: 'customer', l: 'Pelanggan' }, { k: 'office', l: 'Kantor' }, { k: 'due', l: 'Jatuh tempo', h: r => day(r.due) },
      { k: 'late', l: 'Lewat', n: 1, h: r => r.late > 0 ? nf(r.late) + ' hari' : '-' }, money('amount', 'Nilai invoice'), money('balance', 'Sisa tagihan')], { first: { k: 'late', d: -1 } })}</div>`;
  },
  target() {
    if (D.sample) { location.hash = 'dashboard'; return; }
    const all = SalesData.savedTargets(D.tenant), y = S.year ??= year(), months = MON.map((_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
    const offices = D.offices.filter(o => o.id), val = (o, m) => all[o.id]?.[m] ?? 0, juta = v => v ? (v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 }) : '';
    const total = list => juta(sum(list, v => v)) || '0';
    exportTable = () => ({ name: 'target-' + y, head: ['Kantor', ...MON], rows: offices.map(o => [o.name, ...months.map(m => juta(val(o, m)))]) });
    const years = Array.from({ length: +year() + 2 - D.from.slice(0, 4) }, (_, i) => String(+D.from.slice(0, 4) + i));
    $('view').innerHTML = `<div class="panel"><div class="tools"><select id="tYear" aria-label="Tahun">${years.map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select><span>Dalam juta rupiah, termasuk PPN. Tersimpan otomatis di browser ini.</span></div>
      <div class="scroll"><table class="tgrid"><thead><tr><th>Kantor</th>${MON.map(m => `<th class="n">${m}</th>`).join('')}<th class="n">Total</th></tr></thead>
      <tbody>${offices.map((o, r) => `<tr><td>${esc(o.name)}<button class="lk" data-fill="${esc(o.id)}">Samakan dengan Jan</button></td>${months.map((m, c) => `<td><input inputmode="decimal" autocomplete="off" data-o="${esc(o.id)}" data-m="${m}" data-r="${r}" data-c="${c}" value="${juta(val(o, m))}" aria-label="${esc(o.name)}, ${MON[c]} ${y}"></td>`).join('')}<td class="n">${total(months.map(m => val(o, m)))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td>${months.map(m => `<td class="n">${total(offices.map(o => val(o, m)))}</td>`).join('')}<td class="n">${total(offices.flatMap(o => months.map(m => val(o, m))))}</td></tr></tfoot></table></div>
      <p class="note" style="padding-top:12px">Contoh: ketik 1.500 untuk Rp 1,5 miliar. Dari Excel, salin sel angkanya lalu tempel di kotak kiri atas yang dituju.</p></div>`;
  },
  sumber() {
    exportTable = null;
    const map = [['Kantor penjualan', 'tdsls400, cisli310, tcmcs065', 'cofc, dsca'], ['Piutang', 'tfacr200', 'balc, dued'], ['Omzet', 'cisli310', 'amti + txai (nilai bersih + PPN)'], ['Mata uang', 'tdsls400, cisli305, tfacr200', 'ccur'], ['Tanggal, jenis, dan status invoice', 'cisli305', 'idat, doct, stat'], ['Nilai dan jumlah order', 'tdsls401', 'oamt, qoor'], ['Tanda harga termasuk PPN', 'tdsls400', 'cdf_incl'], ['Pengiriman', 'tdsls401', 'dldt'], ['Wilayah', 'tdsls400, cisli310', 'creg'], ['Kanal', 'tdsls401', 'chan'], ['Pelanggan dan produk', 'tdsls401, cisli310', 'ofbp, item'], ['Nama pelanggan dan produk', 'tccom100, tcibd001', 'nama, dsca'], ['Target', '-', 'Diisi per kantor dan bulan lewat tombol Atur target, disimpan di browser']];
    $('view').innerHTML = `<div class="src"><section class="panel all"><h2>${D.sample ? 'Semua angka di sini adalah data contoh' : 'Data dari Infor Data Lake'}</h2><p>${D.sample ? `Nama pelanggan, kantor, order, dan nilainya rekaan. Datanya berisi ${nf(countOrders(D.orders))} order dan ${nf(new Set(D.invoices.map(i => i.doc)).size)} invoice sampai ${day(D.asOf)}, disusun dengan nama tabel dan kolom LN yang sebenarnya. Data asli nanti dibaca dari Infor Data Lake lewat server, tanpa mengubah tampilan.` : `Diambil ${day(D.asOf)}: ${nf(countOrders(D.orders))} order dan ${nf(new Set(D.invoices.map(i => i.doc)).size)} invoice. Nilai USD diubah ke rupiah dengan kurs tetap ${rp(LnMap.KURS.USD)}.`}</p>${D.notes.map(n => `<p>${esc(n)}</p>`).join('')}</section>
    <section class="panel"><h2>Definisi yang dipakai</h2><dl>${[['Omzet', 'Nilai invoice yang sudah dicetak atau dibukukan, dikurangi nota kredit, termasuk PPN, dalam rupiah.'], ['Order masuk', 'Nilai order menurut tanggal order, termasuk order yang belum ditagih. Order rupiah termasuk PPN, order USD tidak kena PPN.'], ['Capaian target', 'Omzet dibagi target satu bulan penuh. Target juga dihitung termasuk PPN. Karena targetnya sebulan penuh, bulan berjalan terlihat lebih rendah.'], ['Perubahan', 'Dibanding periode sebelumnya dengan panjang yang sama, sampai tanggal yang sama.'], ['Perlu perhatian', 'Kantor di bawah 90% target, order belum dikirim lebih dari 30 hari, pelanggan dan produk yang turun lebih dari 20%, serta piutang yang lewat jatuh tempo.'], ['Piutang', 'Sisa tagihan yang belum dibayar pada hari data diambil, dikurangi nota kredit yang belum dipakai. Mencakup semua piutang di LN, tidak hanya dari order penjualan. Filter periode, kanal, dan kantor tidak berlaku di sini.']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section>
    <section class="panel"><h2>Asal setiap angka di Infor LN</h2><table class="stack"><thead><tr><th style="height:38px">Data</th><th>Tabel</th><th>Kolom</th></tr></thead><tbody>${map.map(r => `<tr>${r.map((c, i) => `<td data-l="${['Data', 'Tabel', 'Kolom'][i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table><p style="margin-top:12px">Nama kolom diambil dari skema Data Catalog. Arti beberapa kolom masih perlu dicocokkan dengan data asli.</p></section></div>`;
  }
};

/* ---------- Render dan kejadian ---------- */
function render() {
  P = compute(); const v = view();
  $('title').textContent = VIEWS[v];
  for (const a of document.querySelectorAll('.side a')) a.toggleAttribute('aria-current', a.hash === '#' + v);
  $('filters').hidden = ['sumber', 'piutang', 'target'].includes(v); $('goal').hidden = v === 'target'; $('widgetPop').hidden = v !== 'dashboard'; $('export').hidden = v === 'sumber'; $('reset').hidden = !S.ch && !S.office;
  $('fChannel').value = S.ch; $('fOffice').value = S.office; $('fMonths').value = S.months; $('rangeText').textContent = day(P.from) + ' - ' + day(P.to);
  $('widgetList').innerHTML = Object.entries(CARDS).map(([k, c]) => `<label><input type="checkbox" data-widget="${k}" ${S.hide.includes(k) ? '' : 'checked'}>${c.title}</label>`).join('');
  $('tip').hidden = true; plotObs.disconnect(); pages[v](); save();
}
function go(v) { S.page = 0; if (view() === v) render(); else location.hash = v; scrollTo(0, 0); }
let keep = false, last = '';
addEventListener('hashchange', () => { if (view() !== last && !keep) { S.page = 0; } keep = false; last = view(); render(); });
const closeMenus = not => { for (const m of document.querySelectorAll('.menu')) if (m !== not) { m.hidden = true; m.previousElementSibling.setAttribute('aria-expanded', 'false'); } };
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 2600); }

document.addEventListener('click', e => {
  const b = e.target.closest('button, .side a'), menu = e.target.closest('.menu');
  if (!e.target.closest('.find')) $('hits').hidden = true;
  if (!b) { if (!menu) closeMenus(); return; }
  const d = b.dataset;
  if (b.matches('.side a')) { S.q = ''; S.status = ''; return; }
  if ('menu' in d || b.id === 'widgets') { const m = b.nextElementSibling, open = m.hidden; closeMenus(); m.hidden = !open; b.setAttribute('aria-expanded', open); return; }
  if (d.act) { const k = b.closest('[data-card]').dataset.card; if (d.act === 'hide') { S.hide.push(k); toast('Widget disembunyikan. Tampilkan lagi lewat Atur widget.'); } else S.tables = S.tables.includes(k) ? S.tables.filter(x => x !== k) : [...S.tables, k]; render(); }
  else if (d.mode) { S.mode = d.mode; render(); document.querySelector(`[data-mode=${d.mode}]`)?.focus(); }
  else if (d.todo) attention()[+d.todo].go();
  else if (d.office) { S.office = d.office; go('dashboard'); }
  else if (d.find) { S.q = d.find; S.status = ''; go('order'); }
  else if (d.page) { S.page += +d.page; render(); scrollTo(0, 0); }
  else if (d.sort) { const [id, k, dir] = d.sort.split(':'), cur = document.querySelector(`[data-sort="${d.sort}"]`).parentElement.getAttribute('aria-sort'); S.sort[id] = { k, d: cur === 'none' ? +dir : cur === 'ascending' ? -1 : 1 }; S.page = 0; render(); document.querySelector(`[data-sort^="${id}:${k}:"]`)?.focus(); }
  closeMenus();
});
$('widgetList').addEventListener('change', e => { const k = e.target.dataset.widget; S.hide = e.target.checked ? S.hide.filter(x => x !== k) : [...S.hide, k]; render(); document.querySelector(`[data-widget=${k}]`)?.focus(); });
$('fChannel').onchange = e => { S.ch = e.target.value; S.page = 0; render(); };
$('fOffice').onchange = e => { S.office = e.target.value; S.page = 0; render(); };
$('fMonths').onchange = e => { S.months = +e.target.value; S.page = 0; render(); };
$('reset').onclick = () => { S.ch = S.office = ''; render(); };
$('view').addEventListener('input', e => { if (e.target.id !== 'q') return; const p = e.target.selectionStart; S.q = e.target.value; S.page = 0; render(); $('q').focus(); $('q').setSelectionRange(p, p); });
$('view').addEventListener('change', e => { if (e.target.id === 'fStatus') { S.status = e.target.value; S.page = 0; render(); $('fStatus').focus(); } });

/* Pencarian */
let hitActs = [];
function search() {
  const q = $('search').value.trim().toLowerCase(), box = $('hits'); if (!q) { box.hidden = true; return; }
  const find = (list, kind, act) => [...new Set(list)].filter(x => x.toLowerCase().includes(q)).slice(0, 4).map(x => ({ x, kind, act: () => act(x) }));
  const toOrder = x => { S.ch = S.office = S.status = ''; S.q = x; S.months = 12; go('order'); };
  const from = shift(D.asOf.slice(0, 8) + '01', -11);
  const hits = [...find(D.offices.map(r => r.name), 'Kantor', x => { S.office = D.offices.find(r => r.name === x).id; go('dashboard'); }), ...find(D.orders.map(o => o.customer), 'Pelanggan', x => { S.ch = S.office = ''; S.q = x; go('pelanggan'); }), ...find(D.orders.map(o => o.item), 'Produk', x => { S.q = x; go('produk'); }), ...find(D.orders.filter(o => o.date >= from).map(o => o.no), 'Order', toOrder)];
  hitActs = hits.map(h => h.act);
  box.innerHTML = hits.map((h, i) => `<button data-hit="${i}">${esc(h.x)}<small>${h.kind}</small></button>`).join('') || '<p>Tidak ditemukan.</p>'; box.hidden = false;
}
$('search').addEventListener('input', search); $('search').addEventListener('focus', search);
const useHit = i => { if (!hitActs[i]) return; $('search').value = ''; $('hits').hidden = true; hitActs[i](); };
$('hits').addEventListener('click', e => { const b = e.target.closest('[data-hit]'); if (b) useHit(+b.dataset.hit); });
document.querySelector('.find').addEventListener('keydown', e => {
  const all = [...$('hits').querySelectorAll('button')], i = all.indexOf(document.activeElement);
  if (e.key === 'Enter' && e.target.id === 'search' && !$('hits').hidden) { e.preventDefault(); useHit(0); }
  if (e.key === 'ArrowDown') { e.preventDefault(); all[i + 1]?.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); (all[i - 1] ?? $('search')).focus(); }
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('search').focus(); $('search').select(); }
  if (e.key === 'Escape') { closeMenus(); $('hits').hidden = true; $('tip').hidden = true; }
});

/* Target */
const year = () => D.asOf.slice(0, 4);
const baseGoal = () => sum(D.targets.filter(t => t.month.startsWith(year())), t => t.amount) / 12;
const openGoal = v => { $('goalIn').value = v ?? nf(baseGoal() * S.scale / 1e9, 2); $('goalErr').textContent = ''; $('goalDlg').showModal(); };
$('goal').onclick = () => D.sample ? openGoal() : go('target'); $('goalNo').onclick = () => $('goalDlg').close();
$('goalReset').onclick = () => { S.scale = 1; $('goalDlg').close(); render(); toast('Target dikembalikan ke awal.'); };
$('goalForm').onsubmit = e => { e.preventDefault(); const v = parseFloat($('goalIn').value.replace(/\s/g, '').replace(',', '.'));
  if (!(v > 0 && v < 1e5)) { $('goalErr').textContent = 'Isi angka lebih dari 0, misalnya 14,5.'; return; }
  S.scale = v * 1e9 / baseGoal(); $('goalDlg').close(); render(); toast('Target disimpan di browser ini.'); };

/* Halaman target. Angka memakai format Indonesia: 1.500 atau 1500 atau 1500,5. Bentuk lain ditolak karena artinya bisa ganda. */
const parseJuta = v => { v = v.replace(/^\s*Rp/i, '').replace(/\s/g, ''); if (!v || v === '-') return 0; return /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(v) ? Math.round(parseFloat(v.replace(/\./g, '').replace(',', '.')) * 1e6) : null; };
function setTargets(list) {                       // list: [[kodeKantor, bulan, rupiah]]
  const all = SalesData.savedTargets(D.tenant);
  for (const [o, m, v] of list) { all[o] ??= {}; if (v) all[o][m] = v; else delete all[o][m]; }
  try { SalesData.saveTargets(D.tenant, all); } catch { toast('Target gagal disimpan. Penyimpanan browser penuh atau dimatikan.'); return; }
  D.targets = SalesData.targets(D.tenant);
}
const cellAt = (r, c) => document.querySelector(`[data-r="${r}"][data-c="${c}"]`);
$('view').addEventListener('change', e => {
  const t = e.target, d = t.dataset; if (t.id === 'tYear') { S.year = t.value; render(); return; }
  if (!d.m) return; const v = parseJuta(t.value);
  if (v === null) { t.setAttribute('aria-invalid', 'true'); toast('Angka tidak dikenali. Contoh: 1.500 atau 1500,5.'); return; }
  setTargets([[d.o, d.m, v]]);
  setTimeout(() => { const a = document.activeElement?.dataset ?? {}; render(); if (a.m) { const n = cellAt(a.r, a.c); n?.focus(); n?.select(); } });   // tunggu fokus pindah dulu
});
$('view').addEventListener('paste', e => {
  const d = e.target.dataset, text = e.clipboardData?.getData('text/plain') ?? ''; if (!d.m || !/[\t\n]/.test(text.trimEnd())) return;
  e.preventDefault(); const list = []; let bad = 0, out = 0;
  text.replace(/\r?\n$/, '').split(/\r?\n/).forEach((row, i) => row.split('\t').forEach((v, j) => { const n = cellAt(+d.r + i, +d.c + j), p = parseJuta(v); if (!n) out++; else if (p === null) bad++; else list.push([n.dataset.o, n.dataset.m, p]); }));
  if (bad) { toast(`Tidak ada yang disimpan: ${nf(bad)} sel bukan angka yang dikenali.`); return; }
  setTargets(list); render(); cellAt(d.r, d.c)?.focus(); toast(`${nf(list.length)} target disimpan${out ? `, ${nf(out)} sel di luar tabel dilewati` : ''}.`);
});
$('view').addEventListener('click', e => { const o = e.target.dataset?.fill; if (o == null) return;
  const v = SalesData.savedTargets(D.tenant)[o]?.[S.year + '-01']; if (!v) { toast('Isi dulu target Januari.'); return; }
  setTargets(MON.map((_, i) => [o, `${S.year}-${String(i + 1).padStart(2, '0')}`, v])); render(); });

/* Ekspor */
$('export').onclick = async () => {
  if (!exportTable) return; const t = exportTable();
  const cell = v => { v = String(v ?? ''); if (/^[=+@-]/.test(v) && isNaN(v)) v = "'" + v; return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = '\ufeff' + [t.head, ...t.rows].map(r => r.map(cell).join(';')).join('\r\n'), filename = `${t.name}-${D.asOf}.csv`;
  if (window.claude?.use) {
    const dl = await window.claude.use('downloads').catch(() => null);
    if (dl) { try { await dl.save({ filename, data: csv }); toast('CSV disimpan.'); } catch { toast('CSV tidak jadi disimpan.'); } return; }
    try { await navigator.clipboard.writeText(csv); toast('CSV disalin. Tempel di Excel.'); } catch { toast('Ekspor tidak tersedia di sini.'); } return;
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

/* Mulai */
async function start(prev = {}) {
  $('view').innerHTML = '<p class="empty">Memuat data...</p>';
  try { D = await SalesData.load(); } catch (e) { $('view').innerHTML = `<p class="empty">Data gagal dimuat. Muat ulang halaman atau cek server di terminal.<br>${esc(e.message)}</p>`; return; }
  if (prev.S) Object.assign(S, prev.S);
  if (!D.channels.includes(S.ch)) S.ch = ''; if (!D.offices.some(r => r.id === S.office)) S.office = ''; if (![0, 3, 6, 12].includes(S.months)) S.months = 6; if (!(S.scale > 0)) S.scale = 1;
  $('fChannel').innerHTML = '<option value="">Semua kanal</option>' + D.channels.map(c => `<option>${esc(c)}</option>`).join('');
  $('fOffice').innerHTML = '<option value="">Semua kantor</option>' + D.offices.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
  $('fMonths').lastElementChild.textContent = `Sejak ${monName(D.from)} ${D.from.slice(0, 4)}`;
  if (!D.sample) S.scale = 1;                // skala hanya untuk target data contoh
  $('sampleTag').hidden = !D.sample; $('foot').textContent = 'Data sampai ' + day(D.asOf);
  last = view(); render(); if (prev.goal != null) openGoal(prev.goal);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S, goal: $('goalDlg').open ? $('goalIn').value : null }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
