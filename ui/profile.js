// Açılış ekranı: oyuncunun kendi maçlarından profil. Yardımcılar (h, img, C, pct, nf, S) app.js içinde.
let laneTab = 'all'; let period = 'all'; let keyDraft = ''; let importOpen = null; let sortBy = 'n'; let allChamps = false;
const TIER = { IRON: 'Demir', BRONZE: 'Bronz', SILVER: 'Gümüş', GOLD: 'Altın', PLATINUM: 'Platin', EMERALD: 'Zümrüt', DIAMOND: 'Elmas', MASTER: 'Ustalık', GRANDMASTER: 'Üstatlık', CHALLENGER: 'Şampiyonluk' };
const one = (x) => x.toFixed(1).replace('.', ',');
const p0 = (x) => `%${Math.round(x * 100)}`;
const tierName = (t, d) => `${TIER[t] || t}${d && d !== 'NA' ? ` ${d}` : ''}`;

function rankCard(q, name, big) {
  if (!q) return h('div', { className: 'rank' }, h('span', { className: 'dim small' }, name), h('strong', {}, 'Derecesiz'));
  const n = q.wins + q.losses;
  return h('div', { className: `rank ${big ? 'big' : ''}` }, h('span', { className: 'dim small' }, name), h('strong', {}, tierName(q.tier, q.division)), h('span', { className: 'lp' }, h('span', {}, `${q.lp} LP`), big && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(q.tier) && h('span', { className: 'lpbar', role: 'img', 'aria-label': `Sonraki kümeye ${Math.max(0, 100 - q.lp)} LP` }, h('i', { style: { width: `${Math.min(100, q.lp)}%` } }))),
    n > 0 && h('span', { className: 'dim small' }, `${q.wins} galibiyet, ${q.losses} mağlubiyet (${p0(q.wins / n)})`), big && q.best && h('span', { className: 'dim small' }, `En yüksek: ${tierName(q.best, q.bestDivision)}`));
}
const cell = (v, label, cls) => h('div', { className: 'stat' }, h('strong', { className: cls || '' }, v), h('span', { className: 'dim small' }, label));

function noteText(n) {
  const pair = (a, b) => [h('strong', { className: 'good' }, a), ', ', h('strong', { className: 'bad' }, b)];
  const hiGood = n.hi > n.lo;
  const say = (loT, hiT) => { const lo = `${loT} ${p0(n.lo)} (${n.nLo} maç)`; const hi = `${hiT} ${p0(n.hi)} (${n.nHi} maç)`; return hiGood ? pair(hi, lo) : pair(lo, hi); };
  switch (n.kind) {
    case 'deaths': return ['Az öldüğün maçları kazanıyorsun. ', say(`${n.cut} veya daha az ölünce`, 'daha çok ölünce')];
    case 'length': return [hiGood ? 'Uzun maçlarda daha iyisin. ' : 'Kısa maçlarda daha iyisin. ', say(`${n.cut} dakikaya kadar`, 'daha uzun sürünce')];
    case 'gold': return ['Koridor rakibinle altın farkı. ', say('gerideyken', 'öndeyken')];
    case 'kp': return ['Takım kavgalarına katılımın. ', say(`%${n.cut} veya altında`, 'üstünde')];
    default: return ['Seni zorlayan rakip: ', h('strong', {}, C(n.opp).name), `, ${n.n} maçta ${n.w} galibiyet. Yasaklamayı düşünebilirsin.`];
  }
}

function importBox() {
  const i = S.importing || {};
  if (i.phase) return h('section', { className: 'build' }, h('h2', {}, 'Eski maçların indiriliyor'), i.phase === 'games' && h('progress', { max: i.total, value: i.done, 'aria-label': 'İndirilen maç' }),
    h('p', { className: 'small' }, i.phase === 'list' ? `Maç listesi alınıyor, şimdiye kadar ${nf.format(i.total)} maç bulundu.` : `${nf.format(i.done)} / ${nf.format(i.total)} maç, yaklaşık ${i.minutes} dakika kaldı.`), h('p', { className: 'dim small' }, 'Uygulamayı kullanmaya devam edebilirsin. Kapatırsan açınca kaldığı yerden sürer.'), h('div', {}, h('button', { onclick: () => api.act('stopImport') }, 'Durdur')));
  const start = () => { const k = keyDraft; keyDraft = ''; api.act('importGames', k); };
  // Maçlar zaten indiyse katlı durur.
  const open = importOpen ?? (!!i.error || !!i.finished || !!i.stopped || S.profile.all.n <= 40);
  return h('details', { className: 'fold', open, ontoggle: (e) => { if (e.target.isConnected) importOpen = e.target.open; } }, h('summary', {}, 'Tüm maçlarını indir'),
    i.finished && h('p', { className: 'good small', role: 'status' }, `İndirme bitti, ${nf.format(i.added)} maç eklendi.`), i.stopped && h('p', { className: 'dim small', role: 'status' }, 'Durduruldu. İnen maçlar kayıtlı.'), i.error && h('p', { className: 'bad small', role: 'alert' }, i.error),
    h('p', { className: 'small' }, 'Riot istemcisi yalnızca son maçlarını verir. Ücretsiz bir Riot anahtarıyla eskileri de inerek istatistiklerine eklenir.'),
    h('ol', { className: 'steps' },
      h('li', {}, h('button', { className: 'link', role: 'link', onclick: () => api.act('riot') }, 'developer.riotgames.com'), ' adresini aç ve kendi Riot hesabınla giriş yap.'),
      h('li', {}, 'Sayfadaki "Development API Key" bölümünden anahtarı kopyala. Süresi dolmuş görünüyorsa "Regenerate API Key" ile yenile.'),
      h('li', {}, 'Anahtarı aşağıya yapıştır ve indirmeyi başlat.')),
    h('label', { className: 'field' }, 'Riot API anahtarı', h('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'RGAPI-…', value: keyDraft, oninput: (e) => { keyDraft = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') start(); } })),
    h('div', { className: 'bar' }, h('button', { className: 'primary', onclick: start }, 'İndirmeyi başlat')),
    h('p', { className: 'dim small' }, 'Anahtar yalnızca Riot\'a gönderilir, bilgisayarında şifreli tutulur ve iş bitince silinir. Anahtarını kimseyle paylaşma, herkes kendi anahtarını almalı.'));
}

// Ana ekranda: indirme sürüyorsa durumu, az maç varsa indirme sayfasına yol.
function importHint() {
  if (S.importing?.phase) return importBox();
  if (S.profile.all.n > 40) return null;
  return h('section', {}, h('h2', {}, 'Eski maçların eksik'), h('p', { className: 'dim small' }, `Şu an ${S.profile.all.n} maç kayıtlı. Hepsini indirirsen istatistiklerin daha doğru olur.`), h('div', {}, h('button', { onclick: () => { importOpen = true; go('settings')(); } }, 'Tüm maçlarımı indir')));
}

// Son maç: kendi ortalamana göre nasıldı, sıradaki maçta neye bakmalı.
const REVIEW = {
  deaths: ['30 dakikada ölüm', one, (r) => `30 dakikada ${Math.max(1, Math.round(r.avg))} ölümün altında kal. Geride kaldığında tek başına ilerleme.`],
  cs: ['Minyon / dakika', one, (r) => `Dakikada ${one(r.avg)} minyonu geç. Boş kaldığında en yakın dalgaya dön.`],
  kp: ['Kavgalara katılım', p0, () => 'Haritada kavga başlayınca dalgayı itip takımına katıl.'],
  gold: ['Rakibe altın farkı', (x) => `${x >= 0 ? '+' : '−'}${nf.format(Math.abs(Math.round(x)))}`, () => 'İlk 10 dakikada riskli takasa girme, minyonla dengede kal.'],
};
const BUILDS = { popular: 'En çok kullanılan', match: 'Bu maça göre', damage: 'En çok hasar', winning: 'En çok kazanan', sturdy: 'Dayanıklı' };
const GOAL = { deaths: (k) => `30 dakikada en çok ${Math.max(1, Math.round(k.target))} ölüm`, cs: (k) => `dakikada ${one(k.target)} minyon`, kp: (k) => `kavgaların ${p0(k.target)} kadarına katılma`, gold: (k) => `rakibe karşı en az ${REVIEW.gold[1](k.target)} altın` };
function summaryView() {
  const r = S.profile.review; const k = r.kept;
  return h('div', { className: 'settings' }, h('h1', { className: r.win ? 'good' : 'bad' }, r.win ? 'Kazandın' : 'Kaybettin'),
    k && h('p', { className: 'kept' }, h('strong', { className: k.done ? 'good' : 'bad' }, k.done ? 'Hedefini tutturdun: ' : 'Hedef bu kez olmadı: '), `${GOAL[k.kind](k)}, sen ${REVIEW[k.kind][1](k.now)}.`),
    lastGame(r, 'Bu maç'), buildResults(),
    h('div', {}, h('button', { className: 'primary', onclick: () => api.act('closeSummary') }, 'Profilime dön')));
}
// Seçtiğin build'ler sende nasıl sonuç veriyor?
function buildResults() {
  const l = S.profile.builds; if (!l?.length) return null;
  return h('section', {}, h('h2', {}, "Build'lerin sonuçları"), h('table', {}, h('thead', {}, h('tr', {}, ['Build', 'Maç', 'Kazanma'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, l.map((b) => h('tr', {}, h('td', {}, BUILDS[b.id]), h('td', {}, String(b.n)), h('td', { className: b.n >= 10 ? tone(b.w / b.n) : 'dim' }, p0(b.w / b.n)))))),
    l.every((b) => b.n < 10) && h('p', { className: 'dim small' }, "Oranlar birkaç maçta çok oynar; karşılaştırmak için build başına en az 10 maç gerek."));
}
function lastGame(r, title = 'Son maçın') {
  if (!r) return null; const f = r.rows.find((x) => x.kind === r.focus); const b = r.build;
  return h('section', { className: 'last' }, h('div', { className: 'bar' }, h('h2', {}, title), h('span', { className: 'dim small' }, `${LANES[r.role] || ''}, ${Math.round(r.dur / 60)} dk`)),
    h('div', { className: 'lastline' }, img(C(r.champ)), h('div', {}, h('strong', { className: r.win ? 'good' : 'bad' }, r.win ? 'Galibiyet' : 'Mağlubiyet'), h('span', {}, `${C(r.champ).name}${r.opp ? `, rakip ${C(r.opp).name}` : ''}`)), h('strong', { className: 'big' }, `${r.k} / ${r.d} / ${r.a}`)),
    r.rows.length > 0 && h('table', { className: 'cmp' }, h('thead', {}, h('tr', {}, ['', 'Bu maç', 'Ortalaman'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, r.rows.map((x) => h('tr', {}, h('td', {}, REVIEW[x.kind][0]), h('td', { className: x.z >= 0.5 ? 'good' : x.z <= -0.5 ? 'bad' : '' }, h('strong', {}, REVIEW[x.kind][1](x.now))), h('td', { className: 'dim' }, REVIEW[x.kind][1](x.avg)))))),
    b?.done > 0 && h('p', { className: 'dim small' }, b.played ? `"${BUILDS[b.pick]}" build'iyle oynadın.` : `"${BUILDS[b.pick]}" seçiliydi ama eşyaların çoğu farklıydı, sonuçlara katılmadı.`),
    !r.rows.length && h('p', { className: 'dim small' }, 'Bu koridorda 10 maçı geçince kendi ortalamanla karşılaştırma başlar.'),
    f && h('p', { className: 'goal' }, h('strong', {}, 'Sıradaki maçta: '), REVIEW[f.kind][2](f)));
}
const SORT = { n: ['Maç', (c) => c.n], wr: ['Kazanma', (c) => (c.w + 5) / (c.n + 10)], kda: ['KDA', (c) => c.kda] };
function champTable(d) {
  const list = d.champs.slice().sort((a, b) => SORT[sortBy][1](b) - SORT[sortBy][1](a)); const shown = allChamps ? list : list.slice(0, 8);
  const re = (fn) => () => { fn(); drawn = ''; draw(); };
  return h('section', {}, h('h2', {}, 'Şampiyonların'), h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Şampiyon'), Object.entries(SORT).map(([k, [name]]) => h('th', { scope: 'col', 'aria-sort': sortBy === k ? 'descending' : 'none' }, h('button', { className: 'sort', onclick: re(() => { sortBy = k; }) }, name, sortBy === k && ' ▾'))), h('th', { scope: 'col' }, 'Ö / Ö / A'))),
    h('tbody', {}, shown.map((c) => h('tr', {}, h('td', {}, h('span', { className: 'cname' }, img(C(c.id)), C(c.id).name)), h('td', {}, String(c.n)), h('td', { className: c.n >= 5 ? tone(c.wr) : 'dim' }, h('span', { className: 'wr' }, h('i', { style: { width: `${c.wr * 100}%` } })), p0(c.wr)), h('td', {}, one(c.kda)), h('td', {}, `${one(c.k)} / ${one(c.d)} / ${one(c.a)}`))))),
    list.length > 8 && h('div', {}, h('button', { onclick: re(() => { allChamps = !allChamps; }) }, allChamps ? 'Daha az göster' : `${list.length} şampiyonun hepsini göster`)));
}
const ago = (t) => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d === 1 ? 'dün' : `${d} gün önce`; };

function profileView() {
  const P = S.profile; const part = P.periods[period]; const d = laneTab === 'all' ? part.all : part.lanes[laneTab];
  const tab = (k, name, n) => h('button', { 'aria-pressed': String(laneTab === k), onclick: () => { laneTab = k; drawn = ''; draw(); } }, name, h('small', {}, String(n)));
  const bests = d.best && [['En çok kazandıran', d.best.wr, (c) => p0(c.wr)], ['En iyi KDA', d.best.kda, (c) => one(c.kda)], ['En çok öldürdüğün', d.best.kills, (c) => one(c.k)], ['En az öldüğün', d.best.deaths, (c) => one(c.d)]];
  const face = (d.champs?.[0] || P.all.champs?.[0])?.id;
  const banner = h('section', { className: 'banner' }, splash(face), h('div', { className: 'over' },
    h('div', { className: 'who' }, P.icon != null && S.patch && h('img', { src: `https://ddragon.leagueoflegends.com/cdn/${S.patch}/img/profileicon/${P.icon}.png`, alt: '' }), h('div', {}, h('h1', {}, P.name, h('span', { className: 'dim' }, ` #${P.tag}`)), h('span', { className: 'small' }, `Seviye ${P.level}`))),
    h('div', { className: 'ranks' }, rankCard(P.solo, 'Tekli / Çiftli', true), rankCard(P.flex, 'Esnek'))));
  const filters = h('section', { className: 'wide' }, h('div', { className: 'tabs six', role: 'group', 'aria-label': 'Koridor' }, tab('all', 'Genel', part.all.n), Object.entries(LANES).map(([k, n]) => tab(k, n, part.lanes[k].n))),
    h('div', { className: 'bar' }, h('div', { className: 'periods', role: 'group', 'aria-label': 'Dönem' }, [['all', 'Tümü'], ['month', 'Son 30 gün'], ['last', 'Son 20']].map(([k, n]) => h('button', { 'aria-pressed': String(period === k), onclick: () => { period = k; drawn = ''; draw(); } }, n))), h('span', { className: 'dim small' }, `${nf.format(P.all.n)} maç kayıtlı${P.oldest ? `, en eskisi ${new Date(P.oldest).toLocaleDateString('tr-TR')}` : ''}`)),
    d.n > 0 && h('div', { className: 'stats' }, cell(p0(d.wr), `${d.w} / ${d.n} galibiyet`, tone(d.wr)), cell(one(d.kda), 'KDA'), cell(`${one(d.k)} / ${one(d.d)} / ${one(d.a)}`, 'öldürme / ölüm / asist'), cell(one(d.cs), 'minyon / dakika'), cell(p0(d.kp), 'kavgalara katılım'), cell(`${d.goldDiff >= 0 ? '+' : '−'}${nf.format(Math.abs(Math.round(d.goldDiff)))}`, 'rakibe altın farkı', d.goldDiff >= 0 ? 'good' : 'bad')));
  const left = [
    lastGame(P.review),
    importHint(),
    d.notes?.length > 0 && h('section', {}, h('h2', {}, 'Maçların ne söylüyor?'), h('ul', { className: 'notes' }, d.notes.map((n) => h('li', {}, noteText(n))))),
    bests && h('section', {}, h('h2', {}, 'En iyilerin'), h('div', { className: 'bests' }, bests.map(([t, c, f]) => h('div', { className: 'best' }, img(C(c.id)), h('div', {}, h('span', { className: 'dim small' }, t), h('strong', {}, C(c.id).name), h('span', { className: 'small' }, `${c.n} maçta ${f(c)}`)))))),
    fullscreenNote(),
  ];
  const right = [
    !d.n ? h('p', { className: 'dim' }, 'Bu koridorda kayıtlı maçın yok.') : [
      champTable(d), buildResults(),
      h('section', {}, h('div', { className: 'bar' }, h('h2', {}, 'Son maçlar'), h('span', { className: 'dim small' }, `Son ${P.form.length} maçta ${P.form.filter((x) => x.win).length} galibiyet`)), h('div', { className: 'form', role: 'img', 'aria-label': 'Son maçların sonuçları, soldan sağa eskiden yeniye' }, P.form.slice().reverse().map((x) => h('i', { className: x.win ? 'w' : 'l', title: `${C(x.champ).name}, ${x.win ? 'galibiyet' : 'mağlubiyet'}` }))), h('div', { className: 'games' }, d.recent.map((g) => h('div', { className: `game ${g.win ? 'win' : 'loss'}` }, h('strong', { className: g.win ? 'good' : 'bad' }, g.win ? 'Galibiyet' : 'Mağlubiyet'), img(C(g.champ)), h('span', { className: 'dim small' }, 'vs'), g.opp ? img(C(g.opp)) : h('span'), h('span', {}, `${g.k} / ${g.d} / ${g.a}`), h('span', { className: 'dim small' }, `${LANES[g.role] || ''}, ${Math.round(g.dur / 60)} dk, ${ago(g.at)}`))))),
    ],
  ];
  return [banner, filters, h('div', { className: 'col' }, left), h('div', { className: 'col' }, right)];
}
