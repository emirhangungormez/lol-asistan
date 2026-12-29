const PANEL = location.hash.slice(1);
let dragging = false; let cat = null; let S = null; let last = '';
const nf = new Intl.NumberFormat('tr-TR');
function h(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat(9).filter((x) => x != null && x !== false)); return e; }
function img(o, cls) { if (!o?.icon) return null; const e = h('img', cls); e.src = o.icon; e.alt = o.name; return e; }

// Tek satır: sen, altın farkı, rakip. Açıkken altına eşyalar eklenir.
function lead(me, foe) {
  const d = me.gold - foe.gold; const cls = Math.abs(d) < 300 ? 'even' : d > 0 ? 'ahead' : 'behind';
  return h('span', `lead ${cls}`, cls === 'even' ? 'Başa baş' : `${nf.format(Math.abs(d))} altın ${d > 0 ? 'öndesin' : 'geridesin'}`);
}
const head = (c, foe) => h('span', `mini-side ${foe ? 'foe' : ''}`, h('span', 'face', img(cat.champs[c.id]), h('b', '', String(c.level))), h('span', 'kda', `${c.k}/${c.d}/${c.a}`));
// Oyun minyonu 10'ar 10'ar bildirir; "210+" gerçeği söyler.
const cs = (c) => `${c.cs}${c.cs ? '+' : ''} minyon`;
function sides() { const me = S.cards?.[S.ctx?.me]; const foe = S.cards?.[S.rec?.opponent]; return { me, foe }; }
function duel() {
  const { me, foe } = sides(); if (!me) return [];
  const list = (c, f) => h('div', `side ${f ? 'foe' : ''}`, h('div', 'items', c.items.filter((i) => cat.items[i]).map((i) => img(cat.items[i]))), h('div', 'dim', cs(c)));
  return [h('div', 'duel', list(me), foe && list(foe, true))];
}
const chosen = () => S.order?.list.find((o) => o.id === S.order.pick);
const icons = (o) => h('span', 'order', o.order.map((x) => h('span', `step ${x.have ? 'have' : ''} ${x.id === o.next ? 'next' : ''}`, img(cat.items[x.id]))));
// Seçilen build'in ayrıntısı: sıradaki eşya, eksik altın ve nedenler.
function detail(o, small) {
  const n = o.next && cat.items[o.next];
  const s = o.start && S.order.starter; const row = (label, ids) => h('div', 'now', h('span', 'dim', label), ids.map((i) => img(cat.items[i], 'mini')), h('strong', '', cat.items[ids[0]]?.name));
  // Maç başında önce ne alınacağı; ilk alışverişten sonra kaybolur.
  if (o.start) return [small && icons(o), row('Başla', o.start), s?.why && h('div', 'why', cap(s.why)), !small && s?.alt && row('Ya da', s.alt.ids)];
  return [small && icons(o),
    n ? h('div', 'now', img(n, 'mini'), h('strong', '', n.name), h('span', o.missing === 0 ? 'ready' : 'dim', o.missing == null ? `${nf.format(o.left)} altın` : o.missing === 0 ? 'altının yetiyor' : `${nf.format(o.missing)} altın eksik`)) : h('div', 'ready', 'Build tamam'),
    !small && ((o.reasons || []).length ? o.reasons.map((r) => h('div', 'why', h('b', '', cat.items[r.id].name), `: ${r.text}`)) : h('div', 'dim', o.note))];
}
// Açıkken bütün build'ler listelenir, tıklanan seçilir. Küçükken yalnızca seçilen kalır.
function build(small) {
  const o = chosen(); if (!o) return [];
  if (small) return [h('div', 'detail', detail(o, true))];
  return [h('div', 'builds', S.order.list.map((x) => { const b = h('button', `opt ${x.id === o.id ? 'on' : ''}`, h('span', 'name', x.name), icons(x)); b.type = 'button'; b.title = x.note; b.setAttribute('aria-pressed', String(x.id === o.id)); b.addEventListener('click', () => api.act('buildPick', x.id)); return b; })), h('div', 'detail', detail(o))];
}
const cap = (t) => t[0].toLocaleUpperCase('tr') + t.slice(1);
const TITLE = { build: 'Build seç', duel: 'Rakip' };
function btn(text, label, fn) { const b = h('button', '', text); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
function strip(small) {
  const grip = h('div', 'grip', h('span', 'dots', '⠿'), small || TITLE[PANEL]); grip.title = 'Tutup sürükle';
  grip.addEventListener('pointerdown', (e) => { if (e.button) return; dragging = true; grip.setPointerCapture(e.pointerId); api.act('dragStart', PANEL); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(ev, () => { if (!dragging) return; dragging = false; api.act('dragEnd'); draw(); });
  const c = S.settings.collapsed[PANEL];
  const other = PANEL === 'build' ? 'duel' : 'build';
  const show = !S.settings.panels[other] && btn(PANEL === 'build' ? 'Rakip' : 'Eşya', `${TITLE[other]} panelini aç`, () => api.act('panel', { name: other, on: true })); if (show) show.className = 'reopen';
  return h('div', 'strip', grip, show, btn(c ? '▢' : '–', c ? 'Aç' : 'Küçült', () => api.act('collapse', PANEL)), btn('✕', 'Kapat', () => api.act('panel', { name: PANEL, on: false })));
}
// Küçükken de işe yarasın: tek satırlık özet.
function brief() {
  if (PANEL === 'build') return chosen()?.name || null;
  const { me, foe } = sides(); if (!me) return null;
  return foe ? [head(me), lead(me, foe), head(foe, true)] : [head(me)];
}
function draw() {
  if (!S || !cat || dragging) return;
  const small = !!S.settings.collapsed[PANEL];
  const key = JSON.stringify([S.moving, small, S.settings.panels, S.order, S.cards, S.rec?.opponent, S.rec?.lane]); if (key === last) return; last = key;
  document.body.className = `p-${PANEL} ${S.moving ? 'moving' : ''} ${small ? 'small' : ''}`;
  const body = (PANEL === 'build' ? build(small) : small ? [] : duel()).filter(Boolean);
  // Şerit yalnızca içeriği değişince yenilenir; sürüklerken elden kaçmasın.
  const { me, foe } = sides(); const sum = PANEL === 'duel' || small;
  const p = document.getElementById('p'); const sk = JSON.stringify([small, S.settings.panels, PANEL === 'duel' ? [me, foe].map((c) => c && [c.id, c.level, c.k, c.d, c.a, c.gold]) : small && chosen()?.name]);
  if (p.dataset.strip !== sk || !p.firstChild) { p.dataset.strip = sk; p.replaceChildren(strip(sum && brief()), ...body); } else { while (p.childNodes.length > 1) p.lastChild.remove(); p.append(...body); }
  const r = (p.querySelector('.builds') || p.querySelector('.strip')).getBoundingClientRect(); const b = p.getBoundingClientRect();
  api.act('zone', { name: PANEL, x: b.left, y: b.top, w: b.width, h: r.bottom - b.top + 3 });
}
api.on('catalog', (c) => { cat = c; last = ''; draw(); });
api.on('state', (s) => { S = s; draw(); });
api.act('ready');
