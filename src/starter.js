// Rakibe göre başlangıç eşyası. Karar yalnızca OP.GG'nin dünya geneli verisinden gelir: bu eşleşme,
// aynı koridordaki benzer rakiplere karşı oynanan maçlar ve şampiyonun genel tercihi. Oyuncunun kendi maçları kullanılmaz.
const POKE = new Set([8214, 8229, 8992]); const SHIELD = 1054; const GOLD = 500; const GENERAL = 15; const SIMILAR = 0.5;
const DRINK = new Set([2003, 2031]);
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const far = (c) => (c.base?.attackrange || (['Marksman', 'Mage'].includes(c.tags[0]) ? 550 : 150)) >= 300;

// Aynı koridorda, aynı menzil tipindeki en sık görülen rakipler; sınıfı da aynı olanlar önce.
function similarFoes(foe, me, rows, byEn, limit = 8) {
  return rows.map((r) => ({ c: byEn[r.champion], r })).filter(({ c, r }) => c && c.id !== foe.id && c.id !== me.id && r.role_rate >= 0.1 && far(c) === far(foe))
    .sort((x, y) => (y.c.tags[0] === foe.tags[0]) - (x.c.tags[0] === foe.tags[0]) || y.r.play - x.r.play).slice(0, limit).map((x) => x.c);
}

// similar: benzer rakiplere karşı başlangıç kayıtları. Döner: { ids, why, share, games, similar, alt } ya da null.
function chooseStarter({ g, a, items, me, foe, keystone, similar = [] }) {
  const cost = (ids) => ids.reduce((n, i) => n + (items[i]?.gold || 0), 0); const ok = (x) => x?.ids?.length && x.ids.every((i) => items[i]) && cost(x.ids) <= GOLD;
  const general = list(a?.starter_items).filter(ok).sort((x, y) => y.play - x.play)[0]; const seen = list(g?.starter).filter(ok); const like = similar.filter(ok);
  if (!general && !seen.length && !like.length) return null;
  // Aynı ana eşyayla başlayanlar birleştirilir; iksir sayısı farkı ayrı seçenek sayılmaz.
  const main = (ids) => ids.filter((i) => !DRINK.has(i)).sort((x, y) => x - y).join() || 'iksir'; const groups = new Map();
  const put = (x, w, kind) => {
    const k = main(x.ids); const o = groups.get(k) || { key: k, play: 0, win: 0, here: 0, like: 0, sets: new Map() }; groups.set(k, o);
    o.play += x.play * w; o.win += x.win * w; if (kind) o[kind] += x.play; const s = x.ids.slice().sort((p, q) => q - p).join(); const e = o.sets.get(s) || { ids: x.ids, n: 0 }; e.n += x.play * w; o.sets.set(s, e);
  };
  if (general) put(general, GENERAL / Math.max(1, general.play)); seen.forEach((x) => put(x, 1, 'here')); like.forEach((x) => put(x, SIMILAR, 'like'));
  const all = [...groups.values()]; const sum = (k) => all.reduce((n, o) => n + o[k], 0); const total = sum('play'); const avg = total ? sum('win') / total : 0.5; const here = sum('here'); const wide = sum('like');
  // Oyuncuların tercihi ağır basar; kazanma oranı ancak çok maç birikince sırayı değiştirebilir.
  const rated = all.map((o) => ({ ...o, share: here + wide ? (o.here + o.like) / (here + wide) : null, score: 0.07 * (o.play / total) + (o.win + avg * 300) / (o.play + 300) }))
    .filter((o) => o.play / total >= 0.08).sort((x, y) => y.score - x.score);
  const best = (o) => [...o.sets.values()].sort((x, y) => y.n - x.n)[0].ids; const top = rated[0]; const games = here + wide;
  const alt = games >= 20 ? rated.slice(1).filter((x) => x.share >= 0.15)[0] : null; const pct = (x) => `%${Math.round(x * 100)}`;
  let why = null;
  if (foe && games >= 20) {
    why = `${foe.name}${wide ? ' ve benzeri rakiplere' : ''} karşı${wide ? '' : 'sında'} oynayanların ${pct(top.share)} kadarı bununla başlıyor`;
    if (Number(top.key) === SHIELD && ((far(foe) && !far(me)) || POKE.has(keystone))) why = `${foe.name} uzaktan yıpratır, kalkan canını geri doldurur; oyuncuların ${pct(top.share)} kadarı bununla başlıyor`;
  } else if (foe) why = 'bu eşleşmede az maç var, genel tercih gösteriliyor';
  return { ids: best(top), why, share: top.share, games, similar: wide, alt: alt ? { ids: best(alt), share: alt.share } : null };
}
module.exports = { chooseStarter, similarFoes };
