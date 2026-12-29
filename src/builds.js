// Build seçenekleri: en çok kullanılan, bu maça göre, en çok hasar, en çok kazanan, dayanıklı.
// Hasar bir tahmindir: 6 saniyelik dövüş, tamamlanmış build, seviye 16. Şampiyon yeteneklerinin tek tek oranları veride yok,
// bu yüzden normal saldırı ile yetenek payı en çok kullanılan eşyalardan çıkarılır. Yalnızca oyuncuların gerçekten aldığı eşyalar kullanılır.
const { isFinal, groupOf, suits, offense, compatible, counterBuild } = require('./engine');
const { norm } = require('./buildorder');

const NAMES = { popular: 'En çok kullanılan', match: 'Bu maça göre', damage: 'En çok hasar', winning: 'En çok kazanan', sturdy: 'Dayanıklı' };
const LEVEL = 16; const FIGHT = 6;
const plain = (it) => it.desc.replace(/<br>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const num = (t, re) => Number(t.match(re)?.[1] || 0);
// Açıklamada sayısı yazmayan ya da koşullu etkiler, yaklaşık ortalama değerleriyle.
// hit: her saldırıda fiziksel, hitM: büyü. amp: tüm hasar, ampA: saldırı, ampS: yetenek. burst: dövüş başına. life: dayanıklılık (can).
const EXTRA = {
  3032: { crit: 0.25, as: 0.15 }, 2523: { ampA: 0.07 }, 3036: { amp: 0.06 }, 4645: { amp: 0.08 }, 6676: { amp: 0.04 }, 3089: { apMul: 0.3 },
  6672: { hit: 60 }, 3124: { hitM: 40, as: 0.32 }, 3302: { hitM: 30, pen: 0.25, mpen: 0.25 }, 3153: { hit: 85, life: 200 }, 3115: { hitM: 55 }, 3091: { hitM: 45, life: 150 }, 3042: { ad: 40, hit: 25, burst: 120 }, 3004: { ad: 40, hit: 25, burst: 120 },
  3078: { burst: 420 }, 3100: { burstM: 520 }, 3071: { pen: 0.25 }, 8010: { mpen: 0.25 }, 6653: { burstM: 380, amp: 0.04 }, 3118: { burstM: 200 }, 4646: { burstM: 180 }, 3161: { ampS: 0.1, haste: 12 }, 6699: { burst: 160 }, 2520: { burst: 120 },
  3094: { burstM: 80 }, 3095: { burstM: 160 }, 3087: { burstM: 180 }, 6610: { burst: 140, life: 250 }, 3040: { ap: 40, life: 350 }, 3003: { ap: 40 }, 6657: { ap: 30, life: 200 }, 6697: { ad: 20 }, 2517: { haste: 15, life: 200 },
  3053: { ad: 45, life: 550 }, 3026: { life: 900 }, 3072: { life: 500 }, 6673: { life: 500 }, 3156: { life: 350 }, 6333: { life: 450 }, 3157: { life: 500 }, 3139: { life: 300 }, 3814: { life: 250 }, 6665: { life: 300 }, 2504: { life: 400 }, 2525: { life: 500 },
};
function facts(it) {
  const t = plain(it); const s = it.stats; const x = EXTRA[it.id] || {};
  return {
    ad: (s.FlatPhysicalDamageMod || 0) + (x.ad || 0), ap: (s.FlatMagicDamageMod || 0) + (x.ap || 0), as: (s.PercentAttackSpeedMod || 0) + (x.as || 0), crit: (s.FlatCritChanceMod || 0) + (x.crit || 0),
    critDmg: num(t, /(\d+)% Critical Strike Damage/) / 100, lethality: num(t, /(\d+) Lethality/), pen: x.pen || num(t, /(\d+)% Armor Penetration/) / 100, mflat: num(t, /(\d+) Magic Penetration/), mpen: x.mpen || num(t, /(\d+)% Magic Penetration/) / 100,
    haste: num(t, /(\d+) Ability Haste/) + (x.haste || 0), hit: x.hit || 0, hitM: x.hitM || 0, amp: x.amp || 0, ampA: x.ampA || 0, ampS: x.ampS || 0, apMul: x.apMul || 0, burst: x.burst || 0, burstM: x.burstM || 0,
    hp: (s.FlatHPPoolMod || 0) + (x.life || 0), armor: s.FlatArmorMod || 0, mr: s.FlatSpellBlockMod || 0,
  };
}
const at = (base, per, lv = LEVEL) => (base || 0) + (per || 0) * (lv - 1) * (0.7025 + 0.0175 * (lv - 1));

// Şampiyonun nasıl vurduğu: normal saldırının payı (0-1) ve hasar türü.
function styleOf(champ, damage, core, items) {
  const list = core.map((i) => items[i]).filter((i) => i && isFinal(i)).map(facts); const n = list.length || 1;
  const share = list.filter((f) => f.crit || f.as).length / n; const auto = Math.max(champ.tags[0] === 'Marksman' ? 0.5 : 0, 0.12 + 0.73 * share);
  return { auto, magic: damage === 'AP' ? 1 : damage === 'BOTH' ? 0.4 : 0, base: champ.base || {} };
}
// Ortalama rakip: seviye 16 temel dirençleri ve sınıfına göre beklenen eşya direnci.
// done: rakibin eşyalarının ne kadarı tamam (0-1); erken eşyalar daha dirençsiz rakibe karşı seçilir.
function targetOf(enemies, done = 1) {
  const list = enemies.length ? enemies : [null];
  const lv = Math.round(7 + (LEVEL - 7) * done);
  const one = (c) => { const b = c?.base || {}; const tank = c ? c.tags[0] === 'Tank' : false; const mid = c ? c.tags[0] === 'Fighter' : false; return { armor: at(b.armor || 28, b.armorperlevel || 4.5, lv) + done * (tank ? 130 : mid ? 60 : 25), mr: at(b.spellblock || 31, b.spellblockperlevel || 1.6, lv) + done * (tank ? 80 : mid ? 40 : 20), hp: at(b.hp || 620, b.hpperlevel || 104, lv) + done * (tank ? 1300 : mid ? 900 : 250) }; };
  const all = list.map(one); const avg = (k) => all.reduce((s, x) => s + x[k], 0) / all.length;
  return { armor: avg('armor'), mr: avg('mr'), hp: avg('hp') };
}

// Eşya listesinin tahmini hasarı (dmg) ve dayanıklılığı (life). mix: rakip hasarının fiziksel payı.
function measure(list, style, target, mix = 0.5) {
  const s = { ad: 0, ap: 0, as: 0, crit: 0, critDmg: 0, lethality: 0, pen: 1, mflat: 0, mpen: 1, haste: 0, hit: 0, hitM: 0, amp: 1, ampA: 1, ampS: 1, apMul: 0, burst: 0, burstM: 0, hp: 0, armor: 0, mr: 0 };
  for (const f of list) for (const k of Object.keys(s)) if (k === 'pen' || k === 'mpen') s[k] *= 1 - f[k]; else if (k.startsWith('amp')) s[k] *= 1 + f[k]; else s[k] += f[k];
  const b = style.base; const ap = s.ap * (1 + s.apMul); const crit = Math.min(1, s.crit);
  const hits = Math.min(2.5, (b.attackspeed || 0.65) * (1 + (b.attackspeedperlevel || 2.5) / 100 * 13 + s.as)) * FIGHT * style.auto;
  const casts = (2.2 * (1 - style.auto) + 0.3) * (1 + s.haste / 100);
  const phys = 100 / (100 + Math.max(0, target.armor * s.pen - s.lethality)); const mag = 100 / (100 + Math.max(0, target.mr * s.mpen - s.mflat));
  const swing = (at(b.attackdamage || 60, b.attackdamageperlevel || 3) + s.ad) * (1 + crit * (0.75 + s.critDmg)); const m = style.magic;
  const spellP = (1 - m) * (350 + 2.6 * s.ad); const spellM = m * (450 + 2.1 * ap);
  const dmg = s.amp * (s.ampA * hits * ((swing + s.hit) * phys + s.hitM * mag) + s.ampS * casts * (spellP * phys + spellM * mag) + s.burst * phys + s.burstM * mag);
  const life = (at(b.hp || 620, b.hpperlevel || 104) + s.hp) * (1 + (mix * (at(b.armor || 28, b.armorperlevel || 4.5) + s.armor) + (1 - mix) * (at(b.spellblock || 31, b.spellblockperlevel || 1.6) + s.mr)) / 100);
  return { dmg, life };
}

// En iyi eşya takımı: sırayla ekle, sonra tek tek değiştirerek iyileşme kalmayana dek dene.
function bestSet(pool, slots, items, value, fixed = []) {
  const clash = (ids, id) => ids.some((x) => norm(x) === norm(id) || (groupOf(items[x]) && groupOf(items[x]) === groupOf(items[id])));
  let set = fixed.slice(0, slots); let best = -Infinity;
  const pick = (rest) => pool.filter((id) => !clash(rest, id)).map((id) => [id, value([...rest, id])]).sort((a, b) => b[1] - a[1])[0];
  while (set.length < slots) { const x = pick(set); if (!x) break; set.push(x[0]); best = x[1]; }
  for (let go = true, n = 0; go && n < 20; n++) {
    go = false;
    for (let i = fixed.length; i < set.length; i++) { const rest = set.filter((_, j) => j !== i); const x = pick(rest); if (x && x[1] > best + 1e-9) { set = [...rest, x[0]]; best = x[1]; go = true; break; } }
    // Tek değişim yetmezse ikili değişim: birlikte alınınca güçlenen eşyalar (kritik ve kritik hasarı gibi) kaçmasın.
    for (let i = fixed.length; !go && i < set.length; i++) for (let j = i + 1; !go && j < set.length; j++) {
      const rest = set.filter((_, k) => k !== i && k !== j);
      for (const id of pool) { if (clash(rest, id)) continue; const x = pick([...rest, id]); if (x && x[1] > best + 1e-9) { set = [...rest, id, x[0]]; best = x[1]; go = true; break; } }
    }
  }
  return set;
}
// Alım sırası: ilk eşya oyuncuların gerçekten ilk aldıklarından, sonrası altın başına en çok kazandıran.
function sequence(set, firsts, items, value) {
  const out = []; const left = set.slice();
  while (left.length) {
    const first = !out.length && left.filter((i) => firsts.has(norm(i))); const from = first && first.length ? first : left; const now = out.length ? value(out, set.length) : 0;
    const id = from.map((i) => [i, (value([...out, i], set.length) - now) / items[i].gold]).sort((a, b) => b[1] - a[1])[0][0];
    out.push(id); left.splice(left.indexOf(id), 1);
  }
  return out;
}

// main: { popular, counter }. g: rakip eşleşmesi (yoksa null). wide: eşya havuzunu genişleten herhangi bir eşleşme.
function buildOptions({ popular, counter, g, wide, a, champ, enemies, items, p, slots }) {
  const out = [];
  if (popular) out.push({ id: 'popular', name: NAMES.popular, note: 'Dünya genelinde en sık alınan sıra.', build: popular });
  if (counter) out.push({ id: 'match', name: NAMES.match, note: 'Rakip takıma ve eşyalarına göre değişir.', build: counter });
  if (!popular) return out;
  const src = g || wide; const pool = new Map(); const firsts = new Set(); const cores = [].concat(a.core_items || [], src?.core || []);
  // Oyuncuların en az %2'sinin aldığı eşyalar; genel veride zaten yalnızca en yaygınlar var.
  const games = Math.max(1, ...(src?.single || []).map((s) => s.items.reduce((n, o) => n + o.play, 0))); const seen = new Map();
  const put = (o, sure) => { for (const id of o.ids) if (isFinal(items[id])) { seen.set(id, (seen.get(id) || 0) + o.play); if (sure === true) pool.set(id, 1); } };
  cores.forEach((c) => { const f = c.ids.find((i) => isFinal(items[i])); if (f && c.play >= 20) firsts.add(norm(f)); });
  for (const s of src?.single || []) s.items.forEach((o) => put(o));
  for (const s of [a.core_items, a.fourth_items, a.fifth_items, a.sixth_items, a.last_items]) [].concat(s || []).forEach((o) => put(o, true));
  for (const [id, n] of seen) if (n / games >= 0.02) pool.set(id, 1);
  const real = popular.core.filter((i) => isFinal(items[i])); const fit = suits(real, items); const ids = [...pool.keys()].filter((id) => fit(items[id]));
  // En çok kullanılan sıra eksik kaldıysa en sık alınan uygun eşyalarla tamamlanır.
  for (const id of ids.slice().sort((x, y) => (seen.get(y) || 0) - (seen.get(x) || 0))) { if (popular.core.length + popular.late.length >= slots) break; if (compatible([...popular.core, ...popular.late], id, items)) popular.late.push(id); }
  // Saldırı eşyası almayan şampiyonlarda (tank, koruyucu destek) hasar tahmini anlamsız kalır.
  const fights = real.some((i) => { const o = offense(items[i]); return o.ad || o.ap; });
  const F = new Map([...pool.keys(), ...popular.core, ...popular.late].filter((i) => items[i]).map((i) => [i, facts(items[i])]));
  const style = styleOf(champ, a.damage_type, real, items); const target = targetOf(enemies); const early = Array.from({ length: slots + 1 }, (_, n) => targetOf(enemies, n / slots)); const mix = p.n ? p.ad : 0.5;
  const boots = (id) => (items[id] ? [facts(items[id])] : []);
  const rate = (list, boot = popular.boots, foe = target) => measure([...list.map((i) => F.get(i)).filter(Boolean), ...boots(boot)], style, foe, mix);
  const usual = [...popular.core, ...popular.late]; const base = rate(usual); if (!fights) return out; const same = (x, y) => x.map(norm).sort().join() === y.map(norm).sort().join();
  const add = (o, order, boot) => out.push({ ...o, build: { starter: popular.starter, boots: boot, core: order.slice(0, 3), late: order.slice(3), winRate: null, play: null, reasons: {} } });

  if (ids.length >= slots) {
    const dmg = (l, n) => rate(l, popular.boots, n ? early[l.length] : target).dmg; 
    // İlk eşya, oyuncuların bu şampiyonda gerçekten ilk aldıklarından biri olur.
    const starts = ids.filter((i) => firsts.has(norm(i))); const set = (starts.length ? starts : ids).map((i) => bestSet(ids, slots, items, dmg, [i])).map((l) => [l, dmg(l)]).sort((x, y) => y[1] - x[1])[0][0];
    const share = (counter?.bootPool || []).map((b) => b.id); const boot = [popular.boots, ...share].filter((i) => items[i]).map((i) => [i, rate(set, i).dmg]).sort((x, y) => y[1] - x[1])[0]?.[0] || popular.boots;
    // En çok kullanılan zaten en yüksek hasarı veriyorsa onun sırası korunur.
    const equal = same(set, usual) || rate(set).dmg < base.dmg * 1.005;
    add({ id: 'damage', name: NAMES.damage, note: equal ? 'En çok kullanılan build zaten en yüksek hasarı veriyor.' : 'Dayanıklılığı bırakır, tahmini hasarı en üste çıkarır.' }, equal ? usual : sequence(set, firsts, items, dmg), equal ? popular.boots : boot);
  }
  if (g) {
    const w = counterBuild(g, a, items, { n: 0, heal: [], cc: [] }, slots);
    if (w && !w.thin && !same([...w.core, ...w.late], usual) && !same([...w.core, ...w.late], [...counter.core, ...counter.late])) out.push({ id: 'winning', name: NAMES.winning, note: 'Bu eşleşmede galibiyet oranı en yüksek sıra.', build: { ...w, reasons: {} } });
  }
  if (ids.length >= slots && real.length) {
    const both = (l) => { const v = rate(l); return v.dmg * v.life; }; const set = bestSet(ids, slots, items, both, real.slice(0, 1)); const v = rate(set);
    if (v.life > base.life * 1.08) add({ id: 'sturdy', name: NAMES.sturdy, note: 'Hasarın bir kısmı yerine can ve direnç verir.' }, [real[0], ...sequence(set.slice(1), new Set(), items, (l) => both([real[0], ...l]))], popular.boots);
  }
  return out;
}
const pickOf = (options, id) => options?.find((o) => o.id === id) || options?.[0] || null;
module.exports = { NAMES, buildOptions, pickOf, bestSet, measure, facts, styleOf, targetOf };
