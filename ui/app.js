const LANES = { top: 'Üst', jungle: 'Orman', mid: 'Orta', adc: 'Alt', support: 'Destek' };
let cat = null; let S = null; let drawn = '';
const nf = new Intl.NumberFormat('tr-TR');
const pct = (x) => `%${(x * 100).toFixed(1).replace('.', ',')}`;

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(e.style, v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const img = (o, cls) => (o?.icon ? h('img', { src: o.icon, alt: o.name, title: o.name, className: cls }) : null);
const C = (id) => cat.champs[id] || { name: '?', icon: null };
const tone = (x) => (x >= 0.505 ? 'good' : x < 0.495 ? 'bad' : '');

const fullscreenNote = () => S.fullscreen && h('p', { className: 'note small' }, 'Oyun "Tam Ekran" modunda, paneller üstünde görünmez. Oyunda Ayarlar > Görüntü bölümünden pencere modunu "Kenarlıksız" yap.');

// Ayarlar: günlük ekranlardan ayrı tek sayfa.
let page = null; let hadCtx = false;
const go = (p) => () => { page = p; drawn = ''; draw(); scrollTo(0, 0); };
function settingsView() {
  const s = S.settings; const auto = (name) => (on) => api.act('auto', { name, on });
  const row = (title, text, on, fn) => h('label', { className: 'set' }, h('span', {}, h('strong', {}, title), h('span', { className: 'dim small' }, text)), h('input', { type: 'checkbox', className: 'switch', checked: on, onchange: (e) => fn(e.target.checked) }));
  return h('div', { className: 'settings' }, h('h1', {}, 'Ayarlar'),
    h('section', {}, h('h2', {}, 'Şampiyonu kilitleyince'),
      row('Rünleri ayarla', 'Seçtiğin rün sayfasını istemciye yazar.', s.autoRunes, auto('autoRunes')), row('Büyüleri ayarla', 'Sihirdar büyülerini seçer.', s.autoSpells, auto('autoSpells')),
      row('Mağaza setini ekle', 'Önerilen eşyalar oyun içi mağazada hazır durur.', s.autoItems, auto('autoItems')), row("Sıçra D tuşunda", 'Kapalıysa F tuşuna konur.', s.flashOnD, auto('flashOnD'))),
    h('section', {}, h('h2', {}, 'Oyun içi paneller'), fullscreenNote(),
      row('Build paneli', 'Sol altta build seçenekleri, sıradaki eşya ve eksik altın. Küçültünce yalnızca seçtiğin build kalır.', s.panels.build, (on) => api.act('panel', { name: 'build', on })), row('Rakip karşılaştırma', 'Üstte, koridor rakibinle skor ve altın farkı.', s.panels.duel, (on) => api.act('panel', { name: 'duel', on })),
      h('div', { className: 'set' }, h('span', {}, h('strong', {}, 'Panel yerleri'), h('span', { className: 'dim small' }, 'Üst şeridinden tutup taşı. Ctrl+Shift+H hepsini gizler ve geri getirir.')), h('button', { 'aria-pressed': String(S.moving), onclick: () => api.act('moving', !S.moving) }, S.moving ? 'Yerlerini kaydet' : 'Yerlerini ayarla'))),
    h('section', {}, h('h2', {}, 'Uygulama'),
      row('Oyunla birlikte açıl', 'Bilgisayar açılınca arka planda bekler, LoL istemcisi açılınca görünür. Kapatınca saatin yanındaki simgede durur.', s.autoStart, (on) => api.act('autoStart', on)),
      row('Maç özetini göster', 'Maç bitince pencere öne gelir ve nasıl oynadığını özetler.', s.summary, (on) => api.act('summary', on)),
      row('Hep üstte tut', 'Pencere diğer programların önünde kalır.', s.onTop, (on) => api.act('onTop', on)),
      h('div', { className: 'set' }, h('span', {}, h('strong', {}, 'Örnek maç'), h('span', { className: 'dim small' }, 'Seçim ekranını ve panelleri maça girmeden gösterir.')), h('button', { onclick: () => { page = null; api.act('demo', true); } }, 'Örnek maçla dene')),
      h('div', { className: 'set' }, h('span', {}, h('strong', {}, 'Oyun verisi'), h('span', { className: 'dim small' }, `Yama ${S.patch || '…'}, kaynak OP.GG`)), h('span', { className: 'pair' }, h('button', { onclick: () => api.act('opgg') }, "OP.GG'yi aç"), h('button', { onclick: () => api.act('refresh') }, 'Veriyi yenile')))),
    S.profile && importBox());
}

function header() {
  const phase = S.demo ? 'Örnek maç' : !S.connected ? 'İstemci kapalı' : { ChampSelect: 'Şampiyon seçimi', InProgress: 'Maçta', Reconnect: 'Maçta', Lobby: 'Lobide', Matchmaking: 'Sırada', ReadyCheck: 'Maç bulundu' }[S.phase] || 'İstemciye bağlı';
  const pos = S.rec?.position || S.position;
  return [
    h('div', { className: 'status' }, h('span', { className: `dot ${S.connected ? 'on' : ''}` }), h('strong', {}, phase), S.loading && h('span', { className: 'dim small' }, 'hesaplanıyor…'), h('span', { className: 'grow' }),
      S.update && !['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(S.phase) && h('button', { className: 'primary', title: `Sürüm ${S.update} indirildi`, onclick: () => api.act('update') }, 'Güncelle'),
      S.demo && h('button', { className: 'quiet', onclick: () => api.act('demo', false) }, 'Örneği kapat'), h('button', { className: 'quiet', onclick: go(page ? null : 'settings') }, page ? 'Geri' : 'Ayarlar')),
    S.ctx && !page && h('div', { className: 'tabs', role: 'group', 'aria-label': 'Koridorun' }, Object.entries(LANES).map(([k, n]) => h('button', { 'aria-pressed': String(pos === k), onclick: () => api.act('position', k) }, n))),
  ].filter(Boolean);
}

function idle() {
  const msg = S.unsupported ? ['Bu mod desteklenmiyor', 'Öneriler yalnızca Sihirdar Vadisi maçları için hazırlanıyor.']
    : S.connected ? ['Maç bekleniyor', 'Şampiyon seçimi başlayınca rakipler, counter önerileri, build ve rünler burada kendiliğinden belirir.']
      : ['LoL istemcisi kapalı', 'İstemciyi aç; bağlantı kendiliğinden kurulur.'];
  return h('div', { className: 'idle' }, h('h1', {}, msg[0]), h('p', {}, msg[1]), h('button', { className: 'primary', onclick: () => api.act('demo', true) }, 'Örnek maçla dene'),
    S.top.length > 0 && h('section', {}, h('h2', {}, 'En çok oynadıkların'), h('div', { className: 'icons' }, S.top.map((t) => img(C(t.id))))));
}

// Karşılaşma sahnesi: sen solda, koridor rakibin sağda.
function splash(id, cls) { return id && C(id).splash ? h('img', { src: C(id).splash, alt: '', className: cls }) : null; }
function score(id) { const c = inGame() && S.cards?.[id]; return c ? h('span', {}, `Seviye ${c.level}, ${c.k} / ${c.d} / ${c.a}`) : null; }
function arena() {
  const { rec } = S; const me = rec?.champ || S.ctx.me; const foe = rec?.opponent; const m = rec?.matchup;
  return h('section', { className: 'arena', 'aria-label': 'Karşılaşma' },
    h('div', { className: 'half me' }, splash(me), h('div', { className: 'tag' }, h('h1', {}, me ? C(me).name : 'Şampiyonunu seç'), me && (S.preview === me ? h('span', {}, 'Önizleme') : score(me)))),
    h('div', { className: 'half foe-half' }, splash(foe), h('div', { className: 'tag' }, h('h1', {}, foe ? C(foe).name : 'Rakip bekleniyor'), foe && score(foe))),
    m && h('div', { className: 'odds' }, h('strong', { className: tone(m.winRate) }, pct(m.winRate)), h('span', {}, `kazanma, ${nf.format(m.play)} maç`)));
}

function foes() {
  const { ctx, rec } = S; const order = Object.keys(LANES);
  const list = ctx.enemies.slice().sort((a, b) => order.indexOf(rec?.roles[a.id]) - order.indexOf(rec?.roles[b.id]));
  const p = rec?.profile;
  return h('section', {}, h('h2', {}, 'Rakip takım'),
    h('div', { className: 'foes' }, list.map((e) => h('button', { className: 'foe', 'aria-pressed': String(rec?.opponent === e.id), title: 'Koridor rakibim bu', onclick: () => api.act('opponent', e.id) }, img(C(e.id)), h('span', {}, C(e.id).name), h('span', { className: 'dim' }, LANES[rec?.roles[e.id]] || ' '))),
      Array.from({ length: Math.max(0, 5 - list.length) }, () => h('div', { className: 'foe' }, h('div', { className: 'empty' }), h('span', { className: 'dim' }, 'Seçilmedi')))),
    p?.n > 0 && [h('div', { className: 'mix', role: 'img', 'aria-label': `Fiziksel ${pct(p.ad)}, büyü ${pct(p.ap)}` }, h('i', { style: { width: `${p.ad * 100}%` } }), h('b')),
      h('div', { className: 'legend' }, h('span', {}, h('span', { className: 'bad' }, `%${Math.round(p.ad * 100)}`), ' fiziksel'), h('span', {}, h('span', { style: { color: 'var(--ap)' } }, `%${Math.round(p.ap * 100)}`), ' büyü'),
        p.heal.length > 0 && h('span', {}, `İyileşme: ${p.heal.map((i) => C(i).name).join(', ')}`), p.cc.length > 0 && h('span', {}, `Kitle kontrolü: ${p.cc.map((i) => C(i).name).join(', ')}`))]);
}

function pick(x, sub) {
  const locked = S.ctx.locked;
  return h('button', { className: 'pick', 'aria-pressed': String(S.preview === x.id), disabled: locked, title: locked ? '' : "Build'ini göster", onclick: () => api.act('preview', x.id) }, img(C(x.id)), h('span', {}, h('strong', {}, C(x.id).name), h('span', { className: 'dim small' }, sub)), h('span', { className: `rate ${tone(x.winRate)}` }, pct(x.winRate)));
}
function bans() {
  const { rec } = S; if (!S.ctx.banning || S.ctx.locked || !rec.bans?.length) return null;
  return h('section', {}, h('h2', {}, 'Yasaklama önerisi'), h('p', { className: 'dim small' }, rec.bansFor ? `${C(rec.bansFor).name} oynayanları en çok zorlayan ve sık seçilen rakipler.` : 'Koridorunda hem çok kazanan hem sık seçilen şampiyonlar.'),
    h('div', { className: 'picks' }, rec.bans.map((x) => h('div', { className: 'pick' }, img(C(x.id)), h('span', {}, h('strong', {}, C(x.id).name), h('span', { className: 'dim small' }, `maçların ${pct(x.pickRate)} kadarında seçiliyor`)), h('span', { className: 'rate bad' }, pct(x.winRate))))));
}
function picks() {
  const { rec } = S; if (!rec) return null;
  if (!rec.position) return h('section', {}, h('p', { className: 'dim' }, 'Öneriler için yukarıdan koridorunu seç.'));
  const opp = rec.opponent && C(rec.opponent).name;
  if (inGame()) return null;
  return [
    bans(),
    h('section', {}, h('h2', {}, opp ? `${opp} için en iyi counterlar` : 'Bu koridorun en güçlüleri'), !opp && h('p', { className: 'dim small' }, 'Koridor rakibin seçince liste ona göre değişir.'),
      rec.counters.length ? h('div', { className: 'picks' }, rec.counters.map((x) => pick(x, `${nf.format(x.play)} maç`))) : h('p', { className: 'dim' }, 'Bu eşleşme için yeterli maç yok.')),
    h('section', {}, h('h2', {}, 'Bildiklerinden en iyileri'), h('p', { className: 'dim small' }, 'Ustalığın olanlar, dünya geneli kazanma oranına göre.'),
      rec.pool.length ? h('div', { className: 'picks' }, rec.pool.map((x) => pick(x, `${nf.format(x.play)} maç${opp && !x.matchup ? ', genel oran' : ''}`))) : h('p', { className: 'dim' }, 'Bu koridorda uygun ustalığın bulunamadı.'))];
}

// Build seçenekleri: üstte liste, altında seçilenin ayrıntısı. Aynı seçim oyun içi panelde de geçerli.
function builds() {
  const live = inGame() && S.order; const list = live ? S.order.list : S.rec.options; if (!list?.length) return null;
  const o = list.find((x) => x.id === S.settings.buildPick) || list[0]; const ids = (x) => (live ? x.order.map((y) => y.id) : [x.build.core[0], x.build.boots, ...x.build.core.slice(1), ...x.build.late]).filter(Boolean);
  return h('section', { className: 'build main' }, h('div', { className: 'bar' }, h('h2', {}, 'Build seç'), h('span', { className: 'dim small' }, 'Seçimin oyun içi panelde de görünür')),
    h('div', { className: 'options', role: 'group', 'aria-label': 'Build seçenekleri' }, list.map((x) => h('button', { className: 'option', 'aria-pressed': String(x.id === o.id), title: x.note, onclick: () => api.act('buildPick', x.id) }, h('span', {}, x.name), h('span', { className: 'icons' }, ids(x).map((n) => img(cat.items[n])))))),
    h('p', { className: 'dim small' }, o.id === 'match' && !S.rec.profile.n ? 'Rakipler belli oldukça değişir.' : o.note), live ? livePlan(o) : detail(o.build, o.id === 'match'));
}
// Başlangıç eşyası: rakibe göre seçilir, nedeni yazar.
const cap = (t) => t[0].toLocaleUpperCase('tr') + t.slice(1);
function starter() {
  const s = S.rec.starter; if (!s) return null; const icons = (ids) => h('div', { className: 'icons sm' }, ids.map((i) => img(cat.items[i])), h('span', {}, cat.items[ids[0]]?.name));
  return [h('div', { className: 'row' }, h('span', {}, 'Başlangıç'), h('div', {}, icons(s.ids), s.why && h('p', { className: 'small why-text' }, cap(s.why) + '.'), s.games > 0 && h('p', { className: 'dim small' }, `OP.GG, dünya geneli ${nf.format(s.games)} maç`))),
    s.alt && h('div', { className: 'row' }, h('span', {}, 'Ya da'), h('div', { className: 'icons sm' }, icons(s.alt.ids), h('span', { className: 'dim small' }, `oynayanların ${p0(s.alt.share)} kadarı`)))];
}
function detail(b, main) {
  const it = (i) => img(cat.items[i], b.reasons[i] ? 'why' : ''); const why = Object.entries(b.reasons);
  return [b.play > 0 && h('p', { className: 'dim small' }, `İlk eşyaların kazanma oranı ${pct(b.winRate)}, ${nf.format(b.play)} maç.`),
    main && b.thin && S.rec.opponent && h('p', { className: 'dim small' }, 'Bu eşleşmede az maç var; genel build temel alındı, son eşyalar takıma göre seçildi.'),
    starter(),
    b.boots && h('div', { className: 'row' }, h('span', {}, 'Bot'), h('div', { className: 'icons' }, it(b.boots), h('span', {}, cat.items[b.boots].name))),
    h('div', { className: 'row' }, h('span', {}, 'Ana eşyalar'), h('div', { className: 'icons core' }, b.core.map((i, n) => [n > 0 && h('span', { className: 'arrow', 'aria-hidden': 'true' }, '›'), it(i)]))),
    b.late.length > 0 && h('div', { className: 'row' }, h('span', {}, 'Son eşyalar'), h('div', { className: 'icons' }, b.late.map(it))),
    main && (why.length > 0 || S.rec.tip) && h('ul', { className: 'why-list' }, why.map(([i, t]) => h('li', {}, h('strong', {}, cat.items[i].name), `: ${t}`)), S.rec.tip && h('li', {}, S.rec.tip.text))];
}

function runes() {
  const R = S.rec.runes; if (!R) return null;
  const mode = S.settings.runeMode; const r = (mode === 'counter' && R.counter) || R.popular || R.counter;
  const same = R.counter && R.popular && R.counter.perks.join() === R.popular.perks.join(); const why = Object.entries(r.why || {}); const foe = S.rec.opponent && C(S.rec.opponent).name;
  const P = (id, key) => h('div', { className: `rune ${key ? 'key' : ''} ${r.why?.[id] ? 'hit' : ''}` }, img(cat.perks[id]), h('span', {}, cat.perks[id]?.name || `Rün ${id}`));
  const opt = (k, n) => h('button', { 'aria-pressed': String(mode === k), onclick: () => api.act('runeMode', k) }, n);
  return h('section', { className: 'build' }, h('div', { className: 'bar' }, h('h2', {}, 'Rünler'), h('span', { className: 'dim small' }, r.swaps?.length ? 'takıma göre uyarlandı' : `${pct(r.winRate)}, ${nf.format(r.play)} maç`)),
    h('div', { className: 'pickmode', role: 'group', 'aria-label': 'Rün seçimi' }, opt('popular', 'En çok kullanılan'), opt('counter', 'Karşı takıma göre')),
    mode === 'counter' && !R.counter && h('p', { className: 'dim small' }, foe ? 'Bu eşleşmede yeterli maç yok, en çok kullanılan rün gösteriliyor.' : 'Koridor rakibin belli olunca rün ona göre değişir. Şimdilik en çok kullanılan gösteriliyor.'),
    mode === 'counter' && same && h('p', { className: 'dim small' }, 'Bu maçta karşı takıma göre de en iyisi en çok kullanılan rün.'),
    h('div', { className: 'runes' }, h('div', { className: 'stack' }, r.perks.slice(0, 4).map((x, n) => P(x, n === 0))), h('div', { className: 'stack' }, r.perks.slice(4, 6).map((x) => P(x)), h('p', { className: 'dim small' }, r.perks.slice(6).map((x) => cat.perks[x]?.name || x).join(', ')))),
    mode === 'counter' && R.counter && !same && !why.length && !r.swaps?.length && foe && h('p', { className: 'dim small' }, `${foe} karşısında bu sayfa daha iyi sonuç veriyor.`),
    why.length > 0 && h('ul', { className: 'why-list' }, why.map(([id, t]) => { const old = r.swaps?.find((x) => x[1] === +id); return h('li', {}, h('strong', {}, cat.perks[id]?.name), old ? ` (${cat.perks[old[0]]?.name} yerine): ${t}` : `: ${t}`); })),
    foe && cat.perks[S.rec.foeKeystone] && h('p', { className: 'dim small foe-rune' }, img(cat.perks[S.rec.foeKeystone]), `${foe} en çok ${cat.perks[S.rec.foeKeystone].name} kullanıyor.`),
    h('div', { className: 'bar' }, h('span', { className: 'dim small' }, S.settings.autoRunes ? 'Şampiyonu kilitleyince kendiliğinden yazılır.' : 'Otomatik yazma kapalı.'), h('button', { onclick: () => api.act('runes') }, 'Şimdi uygula')),
    S.runeStatus && h('p', { className: `small ${S.runeStatus.ok ? 'good' : 'bad'}`, role: 'status' }, S.runeStatus.text));
}

// Maç sürerken paneldeki canlı sıra burada da görünür.
const inGame = () => ['InProgress', 'Reconnect'].includes(S.phase) && !S.demo;
function livePlan(o) {
  const n = o.next && cat.items[o.next];
  return [o.start ? starter() : n && h('p', {}, 'Sıradaki: ', h('strong', {}, n.name), o.missing == null ? '' : o.missing === 0 ? ', altının yetiyor' : `, ${nf.format(o.missing)} altın eksik`),
    h('div', { className: 'icons live' }, o.order.map((x) => h('div', { className: `slot ${x.have ? 'have' : ''} ${x.id === o.next ? 'next' : ''}` }, img(cat.items[x.id]), x.have && h('b', {}, '✓')))),
    o.reasons?.length > 0 && h('ul', { className: 'why-list' }, o.reasons.map((r) => h('li', {}, h('strong', {}, cat.items[r.id].name), `: ${r.text}`)))];
}

function champion() {
  const { rec } = S; if (!rec?.position) return null;
  if (!rec.champ) return h('section', {}, h('p', { className: 'dim' }, "Build ve rünleri görmek için bir şampiyon seç ya da listeden birine tıkla."));
  const playing = inGame();
  return [
    builds(),
    !playing && runes(),
    h('section', { className: 'build' }, rec.skills?.length > 0 && h('div', { className: 'row' }, h('span', {}, 'Yetenek'), h('strong', {}, rec.skills.join(' › '))), rec.spells?.length > 0 && h('div', { className: 'row' }, h('span', {}, 'Büyüler'), h('div', { className: 'icons sm' }, rec.spells.map((s) => img(cat.spells[s])))))];
}

function draw() {
  if (!S) return;
  const key = JSON.stringify([S, !!cat]); if (key === drawn) return; drawn = key;
  const main = document.getElementById('app'); const y = scrollY;
  const focus = [...document.querySelectorAll('button,input')].indexOf(document.activeElement);
  const err = S.error || (S.ctx && S.recError);
  if (S.ctx && !hadCtx) page = null; hadCtx = !!S.ctx;
  const body = cat && page ? [settingsView()] : !cat ? [h('div', { className: 'idle' }, h('h1', {}, 'Oyun verisi indiriliyor'), h('p', {}, 'İlk açılışta birkaç saniye sürer.'))]
    : !S.ctx ? (S.summary && S.profile?.review?.id === S.summary ? [summaryView()] : S.profile && !S.unsupported ? profileView() : [idle()]) : [arena(), h('div', { className: 'col' }, fullscreenNote(), foes(), picks()), h('div', { className: 'col' }, champion())];
  document.getElementById('top').replaceChildren(...header());
  main.className = `${page || (S.summary && !S.ctx) ? 'page' : ''} ${!page && !(S.summary && !S.ctx) && (S.ctx || (S.profile && !S.unsupported)) ? 'two' : ''} ${S.loading ? 'loading' : ''}`;
  main.replaceChildren(...(err ? [h('p', { className: 'note', role: 'alert', style: { gridColumn: '1 / -1' } }, err)] : []), ...body);
  document.getElementById('foot').replaceChildren(h('span', {}, `Sürüm ${S.version || ''}`), h('span', {}, `Yama ${S.patch || '…'}`), h('span', {}, S.updatedAt ? `Güncellendi ${new Date(S.updatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : ''), h('span', {}, 'Veri: OP.GG'));
  if (focus >= 0) document.querySelectorAll('button,input')[focus]?.focus({ preventScroll: true });
  scrollTo(0, y);
}
api.on('catalog', (c) => { cat = c; drawn = ''; draw(); });
api.on('state', (s) => { S = s; draw(); });
api.act('ready');
