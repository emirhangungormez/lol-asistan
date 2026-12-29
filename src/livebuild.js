// Maça göre eşya sırası: rakip takımın şampiyonları + skor tablosunda görünen eşyaları.
// Yalnızca oyuncuların bu şampiyonda gerçekten aldığı eşyalar arasından seçer.
const { teamFit, traits, groupOf, isFinal } = require('./engine');
const { buildOrder, costLeft, norm } = require('./buildorder');

const upgradedBoots = (it) => it && it.tags.includes('Boots') && it.gold >= 900;

// Rakiplerin eşyalarından gelen toplamlar. foes: [{ name, items }]
function scan(foes, items) {
  const s = { armor: 0, mr: 0, hp: 0, crit: 0, steal: 0, adGold: 0, apGold: 0 };
  const by = { armor: [], mr: [], hp: [], crit: [], steal: [] };
  for (const f of foes) {
    const mine = { armor: 0, mr: 0, hp: 0, crit: 0, steal: 0 };
    for (const id of f.items) {
      const it = items[id]; if (!it) continue; const x = it.stats;
      mine.armor += x.FlatArmorMod || 0; mine.mr += x.FlatSpellBlockMod || 0; mine.hp += x.FlatHPPoolMod || 0;
      mine.crit += x.FlatCritChanceMod || 0;
      if (it.gold >= 900 && (x.PercentLifeStealMod || it.tags.includes('LifeSteal') || it.tags.includes('SpellVamp'))) mine.steal++;
      s.adGold += (x.FlatPhysicalDamageMod || 0) * 35 + ((x.PercentAttackSpeedMod || 0) + (x.FlatCritChanceMod || 0)) * 2500;
      s.apGold += (x.FlatMagicDamageMod || 0) * 20;
    }
    for (const k of Object.keys(by)) { s[k] += mine[k]; if (mine[k] > 0) by[k].push([f.name, mine[k]]); }
  }
  s.who = (k) => { const l = by[k].sort((a, b) => b[1] - a[1]).map((x) => x[0]); return l.length > 2 ? `${l[0]}, ${l[1]} ve ${l.length - 2} kişi daha` : l.join(' ve '); };
  return s;
}

function liveFit(it, s) {
  const t = traits(it); const out = []; const add = (v, why) => { if (v > 0.002) out.push([v, why]); };
  if (t.armorPen) add(Math.min(0.045, s.armor / 200 * 0.03), `${s.who('armor')} zırh topluyor (+${Math.round(s.armor)})`);
  if (t.magicPen) add(Math.min(0.045, s.mr / 160 * 0.03), `${s.who('mr')} büyü direnci topluyor (+${Math.round(s.mr)})`);
  if (t.wounds) add(Math.min(0.035, s.steal * 0.014), `${s.who('steal')} can çalma eşyası aldı`);
  if (t.shred || /bonus Health/i.test(it.desc) && t.armorPen) add(Math.min(0.02, s.hp / 3000 * 0.02), `${s.who('hp')} can topluyor (+${Math.round(s.hp)})`);
  if (/less damage from Critical/i.test(it.desc)) add(Math.min(0.03, s.crit * 0.03), `${s.who('crit')} kritik eşyası topluyor`);
  return { score: out.reduce((n, x) => n + x[0], 0), reason: out.sort((a, b) => b[0] - a[0])[0]?.[1] || null };
}

function matchOrder(build, team, foes, owned, gold, items, slots = 5) {
  if (!build) return null;
  const s = scan(foes, items);
  // Hasar türü: seçimden gelen tahmin, eşyalar arttıkça gerçekte aldıklarıyla değişir.
  const spent = s.adGold + s.apGold; const w = Math.min(0.7, spent / 12000);
  const ad = team.ad * (1 - w) + (spent ? s.adGold / spent : 0) * w;
  const p = { ...team, ad, ap: 1 - ad };
  const inv = owned.map(norm);
  // Parçası alınmış eşya öne geçer; sıra her küçük değişimde zıplamaz.
  const started = (id) => { const it = items[id]; return it?.gold ? 0.03 * (1 - costLeft(id, inv.slice(), items) / it.gold) : 0; };
  const rate = (x, k, wounded) => {
    const it = items[x.id]; const f = teamFit(it, wounded ? { ...p, heal: [] } : p); const l = liveFit(it, wounded ? { ...s, steal: 0 } : s);
    // "İyileşen rakip yok" cezası, rakip can çalma aldıysa geçersiz.
    const undo = !wounded && s.steal && !p.heal.length && traits(it).wounds ? 0.015 * Math.min(1, p.n / 3) : 0;
    return { id: x.id, live: l.score, score: x.base + k * (f.score + undo) + l.score + started(x.id), why: l.reason || f.reasons[0] || null };
  };
  const done = owned.filter((id) => isFinal(items[id]) || [3040, 3042, 3121].includes(id));
  const ownBoots = owned.find((id) => upgradedBoots(items[id]));
  const boots = ownBoots || build.bootPool.map((x) => rate(x, 1, false)).sort((a, b) => b.score - a.score)[0]?.id || build.boots;
  const fits = (list, id) => !list.some((x) => norm(x) === norm(id) || (groupOf(items[x]) && groupOf(items[x]) === groupOf(items[id])));
  const plan = [...done]; const rest = [];
  for (const id of build.core) if (plan.length + rest.length < slots && fits([...plan, ...rest], id)) rest.push(id);
  const late = []; const why = {};
  while (done.length + rest.length + late.length < slots) {
    const taken = [...done, ...rest, ...late.map((x) => x.id)]; const wounded = taken.some((id) => items[id] && traits(items[id]).wounds);
    const best = build.pool.filter((x) => items[x.id] && fits(taken, x.id)).map((x) => rate(x, 1.4, wounded)).sort((a, b) => b.score - a.score)[0];
    if (!best) break; late.push(best);
  }
  // Rakibin eşyası güçlü bir karşılık istiyorsa, ilk ana eşyadan sonra öne alınır.
  const urgent = done.length ? late.find((x) => x.live >= 0.02) : null;
  const seq = [...(urgent ? [urgent.id] : []), ...rest, ...late.filter((x) => x !== urgent).map((x) => x.id)];
  for (const id of [boots, ...seq]) { if (owned.includes(id)) continue; const r = rate({ id, base: 0 }, 1, false); if (r.why) why[id] = r.why; }
  const all = [...done, ...seq];
  const o = buildOrder({ starter: build.starter, boots, core: all.slice(0, 1), late: all.slice(1) }, owned, gold, items);
  // En fazla iki neden: önce sıradaki eşya, sonra diğerleri.
  o.reasons = [o.next, ...seq].filter((id, i, l) => id && why[id] && l.indexOf(id) === i).slice(0, 2).map((id) => ({ id, text: why[id] }));
  return o;
}

// Rakipten etkilenmeyen sıra; farklı bir bot ya da build dışı eşya alındıysa onu sayar.
function popularOrder(build, owned, gold, items) {
  if (!build) return null;
  const own = owned.find((id) => upgradedBoots(items[id]));
  const list = [...build.core, ...build.late]; const has = (id) => owned.some((x) => norm(x) === norm(id));
  // Bu build'de olmayan bitmiş eşya da yuva kaplar: başa yazılır, henüz alınmamış son eşyalar düşer.
  const extra = owned.filter((id, i) => isFinal(items[id]) && owned.indexOf(id) === i && !list.some((x) => norm(x) === norm(id)));
  const keep = list.filter((id) => has(id) || !extra.some((x) => groupOf(items[x]) && groupOf(items[x]) === groupOf(items[id])));
  while (extra.length + keep.length > list.length) { const i = keep.findLastIndex((id) => !has(id)); if (i < 0) break; keep.splice(i, 1); }
  const all = [...extra, ...keep];
  return buildOrder({ ...build, boots: own || build.boots, core: all.slice(0, 1), late: all.slice(1) }, owned, gold, items);
}
// Alt koridor görevi bitince oyun ayakkabıyı ayrı yuvaya taşır ve eşya listesinden siler. Bu sınıf onu hatırlar.
class BootMemory {
  constructor() { this.reset(); }
  reset() { this.seen = {}; this.time = 0; }
  // cards: { id: { items, position } } — listeye saklı ayakkabıyı ekler. gold: benim altınım (yalnızca meId için).
  apply(cards, items, meId, gold, time) {
    if (time < this.time - 5) this.reset(); this.time = time;
    for (const c of Object.values(cards)) {
      const now = c.items.find((i) => items[i]?.tags.includes('Boots')); const key = c.items.join();
      const s = this.seen[c.id] || (this.seen[c.id] = { boots: 0, key, gold });
      if (now) Object.assign(s, { boots: now, hidden: false });
      else if (c.position === 'adc') {
        if (s.boots) {
          s.hidden = true;
          // Yuvadaki temel ayakkabı yükseltilince liste değişmez, yalnızca altın azalır.
          if (c.id === meId && s.boots === 1001 && s.key === key && s.gold - gold >= 500) s.boots = -1;
        } else if (time > 1200) { s.boots = -1; s.hidden = true; } // uygulama maçın ortasında açıldı
      } else s.boots = 0;
      Object.assign(s, { key, gold });
      c.boots = s.hidden ? s.boots : 0; // -1: var ama hangisi belli değil
      if (c.boots > 0) { c.items = [...c.items, c.boots]; c.gold += items[c.boots].gold; }
    }
    return cards;
  }
}
module.exports = { BootMemory, matchOrder, popularOrder, scan, liveFit };
