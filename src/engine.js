// Öneri motoru: saf hesaplar + OP.GG verisini birleştiren recommend().
const LANES = ['top', 'jungle', 'mid', 'adc', 'support'];

const HEALERS = new Set(['Aatrox', 'Soraka', 'Yuumi', 'Vladimir', 'Sylas', 'DrMundo', 'Swain', 'Warwick', 'Briar', 'Fiddlesticks', 'Illaoi', 'Olaf', 'Nami', 'Sona', 'Seraphine', 'Senna', 'Kayn', 'Samira', 'Zac', 'Trundle', 'Nasus', 'Volibear', 'Renekton', 'Viego', 'Gwen', 'Milio', 'Taric', 'Belveth']);
const HARD_CC = new Set(['Leona', 'Nautilus', 'Amumu', 'Morgana', 'Lissandra', 'Malzahar', 'Sejuani', 'Ashe', 'Skarner', 'Rell', 'Thresh', 'Blitzcrank', 'Maokai', 'Zac', 'Ornn', 'Annie', 'Rammus', 'Alistar', 'Braum', 'Galio', 'Cassiopeia', 'Veigar', 'Lux', 'Elise', 'Vi', 'Warwick', 'Neeko', 'Poppy', 'Sion', 'Chogath', 'Malphite', 'Fiddlesticks', 'TwistedFate', 'Nami', 'Pantheon', 'Jarvan', 'JarvanIV', 'Pyke', 'Rakan']);

// Az maçlı eşleşmelerin abartılı oranlarını %50'ye (ya da verilen beklentiye) çeker.
const shrink = (win, play, prior = 0.5, k = 300) => (win + prior * k) / (play + k);

function roleRates(meta, champ) {
  return Object.fromEntries(LANES.map((l) => [l, meta[l].find((x) => x.champion === champ.en)?.role_rate || 0]));
}
function mainRole(meta, champ) {
  const r = roleRates(meta, champ);
  return LANES.reduce((a, b) => (r[b] > r[a] ? b : a));
}

// Rakiplerin koridorlarını, oynanma oranlarına göre en olası dağılımla tahmin eder.
function assignRoles(enemies, meta) {
  const res = {}; const free = new Set(LANES); const open = [];
  for (const e of enemies) {
    if (e.position && free.has(e.position)) { res[e.champ.id] = e.position; free.delete(e.position); } else open.push(e);
  }
  const rates = open.map((e) => roleRates(meta, e.champ));
  let best = -Infinity; let pick = [];
  (function go(i, used, score) {
    if (i === open.length) { if (score > best) { best = score; pick = [...used]; } return; }
    for (const l of free) if (!used.includes(l)) go(i + 1, [...used, l], score + Math.log((rates[i][l] || 0) + 0.005));
  })(0, [], 0);
  open.forEach((e, i) => { if (pick[i]) res[e.champ.id] = pick[i]; });
  return res;
}

// enemies: [{champ, damage:'AD'|'AP'|'BOTH', threat}]  → takım profili. Koridor rakibi iki kat ağırlıklı.
function profile(enemies, oppId) {
  let ad = 0; let ap = 0; let tank = 0; let total = 0; const heal = []; const cc = []; let burst = 0; let crit = 0;
  for (const { champ, damage, threat = 1 } of enemies) {
    const w = threat * (champ.id === oppId ? 2 : 1);
    const dealer = champ.tags[0] === 'Support' || champ.tags[0] === 'Tank' ? 0.6 : 1;
    const share = damage === 'AD' ? 0.9 : damage === 'AP' ? 0.1 : damage === 'BOTH' ? 0.5 : champ.info.attack / Math.max(1, champ.info.attack + champ.info.magic);
    ad += w * dealer * share; ap += w * dealer * (1 - share);
    total += w;
    if (champ.tags.includes('Tank')) tank += w * (champ.tags[0] === 'Tank' ? 1 : 0.6);
    if (champ.tags[0] === 'Assassin') burst += w;
    if (champ.tags[0] === 'Marksman') crit += w;
    if (HEALERS.has(champ.key)) heal.push(champ);
    if (HARD_CC.has(champ.key)) cc.push(champ);
  }
  const dmg = ad + ap || 1;
  return { n: enemies.length, ad: ad / dmg, ap: ap / dmg, tank: total ? tank / total : 0, burst: total ? burst / total : 0, crit: total ? crit / total : 0, heal, cc };
}

const has = (it, re) => re.test(it.desc);
function traits(it) {
  return {
    armor: it.stats.FlatArmorMod || 0, mr: it.stats.FlatSpellBlockMod || 0,
    wounds: has(it, /\bWounds\b/i),
    armorPen: has(it, /% ?(<\/attention>)? ?Armor Penetration/i) || it.from.includes('3035') || it.id === 3071,
    magicPen: has(it, /% ?(<\/attention>)? ?Magic Penetration/i),
    tenacity: has(it, /Tenacity/i) || it.tags.includes('Tenacity'),
    shred: [3153, 6653].includes(it.id),
  };
}

// Eşyanın rakip takıma uygunluğu, kazanma oranı puanı cinsinden (0.01 = %1).
function teamFit(it, p) {
  if (!it || !p.n) return { score: 0, reasons: [] };
  const t = traits(it); const reasons = []; let score = 0;
  const conf = Math.min(1, p.n / 3);
  const add = (v, why) => { score += v; if (v >= 0.006 && why) reasons.push(why); };
  const pct = (x) => `%${Math.round(x * 100)}`;
  if (t.armor && !t.mr) add((p.ad - 0.5) * 0.08, `rakip hasarının ${pct(p.ad)} kadarı fiziksel`);
  if (t.mr && !t.armor) add((p.ap - 0.5) * 0.08, `rakip hasarının ${pct(p.ap)} kadarı büyü`);
  if (t.wounds) add(p.heal.length ? Math.min(0.03, 0.012 * p.heal.length) : -0.015, `${p.heal.slice(0, 2).map((c) => c.name).join(' ve ')} iyileşmesini azaltır`);
  if (t.armorPen || t.magicPen) add((p.tank - 0.2) * 0.05, 'dayanıklı rakiplerin direncini deler');
  if (t.shred) add((p.tank - 0.2) * 0.04, 'yüksek canlı rakiplere etkili');
  if (t.tenacity && p.cc.length) add(Math.min(0.02, 0.007 * p.cc.length), `kitle kontrolüne karşı (${p.cc.slice(0, 2).map((c) => c.name).join(', ')})`);
  return { score: score * conf, reasons };
}

// Birlikte alınamayan eşyalar.
function groupOf(it) {
  if (!it) return null;
  if (it.from.includes('3035') || it.id === 3071) return 'zırh delme';
  if (it.from.includes('4630') || it.id === 3135) return 'büyü delme';
  if (it.from.includes('3077')) return 'hydra';
  if (has(it, /Lifeline/i)) return 'lifeline';
  if (has(it, /Spellblade/i)) return 'spellblade';
  if (has(it, /Annul/i)) return 'annul';
  if (it.id === 3004 || it.id === 3042) return 'manamune';
  if (it.id === 3003 || it.id === 3040) return 'başmelek';
  return null;
}
const isFinal = (it) => it && it.id < 100000 && it.gold >= 2000 && !it.tags.includes('Boots') && (!it.into.length || it.gold >= 2600);
const compatible = (ids, id, items) => !ids.includes(id) && !(groupOf(items[id]) && ids.some((x) => groupOf(items[x]) === groupOf(items[id])));

// Tamamlanmış build'lerin oranı hep yüksek görünür (kazanan taraf daha çok eşya bitirir).
// Bu yüzden her seçenek kendi grubunun ortalamasıyla kıyaslanır.
const pooled = (l) => { const p = l.reduce((s, x) => s + x.play, 0); return p ? l.reduce((s, x) => s + x.win, 0) / p : 0.5; };
const asList = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const byPlay = (l) => asList(l).slice().sort((a, b) => b.play - a.play);

// Eşyanın tarzı: saldırı değeri altın cinsinden (ad: fiziksel/saldırı hızı/kritik, ap: büyü).
const offense = (it) => ({ ad: (it.stats.FlatPhysicalDamageMod || 0) * 35 + ((it.stats.PercentAttackSpeedMod || 0) + (it.stats.FlatCritChanceMod || 0)) * 2500, ap: (it.stats.FlatMagicDamageMod || 0) * 20 });
// Ana eşyalara uymayanı eler: fiziksel build'e büyücü eşyası, hasarcıya saf tank eşyası girmesin.
function suits(ids, items) {
  const all = ids.map((i) => items[i]).filter(Boolean).map(offense); if (!all.length) return () => true;
  const ad = all.reduce((n, x) => n + x.ad, 0); const ap = all.reduce((n, x) => n + x.ap, 0);
  const tanky = all.some((x) => !x.ad && !x.ap); const total = ad + ap;
  return (it) => {
    const o = offense(it);
    if (!o.ad && !o.ap) return tanky || !total;
    if (!total) return true;
    return o.ap > o.ad ? ap / total >= 0.4 : ad / total >= 0.4;
  };
}

// Alt koridorun görev ödülü ayakkabıya ayrı yuva verir: 6 eşya + ayakkabı.
const slotsFor = (position) => (position === 'adc' ? 6 : 5);

// Genel (en çok kullanılan) build.
function popularBuild(a, items, slots = 5) {
  const core = byPlay(a.core_items)[0]; if (!core) return null;
  const ids = core.ids.slice(); const late = [];
  const fit = suits(ids, items);
  for (const slot of [a.fourth_items, a.fifth_items, a.sixth_items, a.last_items, a.last_items, a.last_items]) {
    if (ids.length + late.length >= slots) break;
    const x = byPlay(slot).find((o) => isFinal(items[o.ids[0]]) && fit(items[o.ids[0]]) && compatible([...ids, ...late], o.ids[0], items));
    if (x) late.push(x.ids[0]);
  }
  return {
    starter: byPlay(a.starter_items)[0]?.ids || [], boots: byPlay(a.boots)[0]?.ids[0] || null, core: ids, late,
    winRate: core.play ? core.win / core.play : null, play: core.play, reasons: {},
  };
}

// Rakibe ve takıma özel build. g: eşleşme verisi, a: genel veri.
function counterBuild(g, a, items, p, slots = 5) {
  const generalCore = byPlay(a.core_items)[0];
  const usable = (c) => c.ids.length >= 2 && c.ids.every((i) => isFinal(items[i]) || (items[i]?.id === 3042 || items[i]?.id === 3040));
  const all = byPlay(g?.core).filter(usable);
  const maxPlay = all[0]?.play || 0;
  // Eşleşmede yeterli maç yoksa genel build temel alınır, takıma göre ayar yine yapılır.
  let cands = maxPlay >= 40 ? all.filter((c) => c.play >= Math.max(25, maxPlay * 0.12)) : [];
  const thin = !cands.length;
  if (thin && generalCore) cands = [{ ...generalCore, general: true }];
  if (!cands.length) return null;
  const baseWr = pooled(all);
  const core = cands.map((c) => ({ ...c, score: c.general ? 0 : shrink(c.win, c.play, baseWr, 400) + 0.025 * (c.play / maxPlay) + c.ids.reduce((s, i) => s + teamFit(items[i], p).score, 0) }))
    .sort((x, y) => y.score - x.score)[0];

  const boots = byPlay(g?.boots?.length ? g.boots : a.boots).filter((b) => items[b.ids[0]]);
  const bPlays = boots.reduce((s, b) => s + b.play, 0) || 1;
  const bootPool = boots.filter((b) => b.play / bPlays >= 0.04).map((b) => ({ id: b.ids[0], base: shrink(b.win, b.play, pooled(boots), 800) + 0.05 * (b.play / bPlays) }));
  const boot = bootPool.map((b) => ({ id: b.id, score: b.base + teamFit(items[b.id], p).score }))
    .sort((x, y) => y.score - x.score)[0]?.id || boots[0]?.ids[0] || null;

  const pool = new Map();
  const put = (o, w) => { const id = o.ids[0]; if (!isFinal(items[id]) || o.play < 20) return; const e = pool.get(id) || { win: 0, play: 0, share: 0 }; e.win += o.win; e.play += o.play; e.share = Math.max(e.share, (o.pick_rate || 0) * w); pool.set(id, e); };
  for (const s of g?.single || []) if (s.depth >= 3) s.items.forEach((o) => put(o, 1));
  for (const o of g?.last || []) put(o, 0.6);
  for (const s of [a.fourth_items, a.fifth_items, a.sixth_items]) byPlay(s).forEach((o) => put({ ...o, win: (o.win / o.play) * Math.min(o.play, 400), play: Math.min(o.play, 400) }, 1));
  const fit = suits(core.ids, items);
  const latePool = [...pool].filter(([id]) => fit(items[id])).map(([id, e]) => ({ id, base: shrink(e.win, e.play, pooled([...pool.values()]), 400) + 0.04 * Math.min(0.5, e.share) }));
  const ranked = latePool.map((x) => ({ id: x.id, score: x.base + 1.4 * teamFit(items[x.id], p).score })).sort((x, y) => y.score - x.score);
  const late = [];
  for (const r of ranked) { if (core.ids.length + late.length >= slots) break; if (compatible([...core.ids, ...late], r.id, items)) late.push(r.id); }

  const reasons = {};
  for (const id of [boot, ...core.ids, ...late]) { const r = teamFit(items[id], p).reasons; if (r.length) reasons[id] = r[0]; }
  return { starter: byPlay(g?.starter)[0]?.ids || byPlay(a.starter_items)[0]?.ids || [], boots: boot, core: core.ids, late, winRate: core.play ? core.win / core.play : null, play: core.play, general: !!core.general, thin, reasons, pool: latePool, bootPool };
}

// İyileşme çoksa ve build'de ağır yara yoksa, sınıfa uygun olanı hatırlat.
function woundsTip(build, champ, damage, items, p) {
  if (!build || !p.heal.length) return null;
  const ids = [build.boots, ...build.core, ...build.late];
  if (ids.some((i) => items[i] && traits(items[i]).wounds)) return null;
  const id = champ.tags[0] === 'Tank' ? 3075 : damage === 'AP' ? 3165 : champ.tags.includes('Marksman') ? 3033 : 6609;
  return items[id] ? { id, text: `${p.heal.slice(0, 2).map((c) => c.name).join(' ve ')} çok iyileşirse ${items[id].name} eklemeyi düşün.` } : null;
}

const BURST_KEYS = new Set([8112, 8128, 9923, 8369]); // Elektrik, Kara Hasat, Sağanak, İlk Vuruş
const POKE_KEYS = new Set([8214, 8229, 8992]); // Aery, Kuyruklu Yıldız, Ölümateşi

// Rün sayfasının rakip takıma uygunluğu (0.01 = %1) ve nedenleri. foe: { name, keystone } en olası rün.
function runeFit(perks, p, foe) {
  const why = {}; let score = 0; const conf = Math.min(1, p.n / 3);
  const add = (id, v, text) => { if (!perks.includes(id)) return; score += v; if (v >= 0.003 && text) why[id] = text; };
  const names = (l) => l.slice(0, 2).map((c) => c.name).join(' ve ');
  const cc = p.cc.length ? Math.min(0.014, 0.005 * p.cc.length) : -0.005;
  add(8242, cc * conf, `kitle kontrolüne karşı (${names(p.cc)})`);
  add(5013, cc * conf, `kitle kontrolüne karşı (${names(p.cc)})`);
  add(8017, (p.tank - 0.2) * 0.05 * conf, 'rakipte yüksek canlı şampiyonlar var');
  add(8014, (0.25 - p.tank) * 0.03 * conf, 'rakip takım kırılgan');
  add(8010, (p.tank - 0.2) * 0.03 * conf, 'dayanıklı rakiplere uzun dövüşte etkili');
  if (foe && BURST_KEYS.has(foe.keystone)) add(8473, 0.01, `${foe.name} genelde ani hasar rünü alır`);
  else add(8473, (p.burst - 0.15) * 0.03 * conf, 'rakipte suikastçı var');
  add(8444, foe && POKE_KEYS.has(foe.keystone) ? 0.01 : -0.002, foe && `${foe.name} genelde uzaktan yıpratma rünü alır`);
  return { score, why };
}

// Aynı sıradaki rünler birbirinin yerine her zaman seçilebilir. Ana rüne dokunulmaz.
const SLOTS = [[8014, 8017, 8299], [8473, 8444, 8429], [8451, 8242, 8453]];
function adapt(perks, p, foe, used) {
  const out = perks.slice(); const swaps = [];
  out.forEach((id, i) => {
    const slot = i === 8 ? [5001, 5011, 5013] : i < 6 ? SLOTS.find((x) => x.includes(id)) : null;
    if (!slot) return;
    const fit = (x) => runeFit([x], p, foe).score;
    const best = slot.filter((x) => x !== id && used.has(x)).sort((x, y) => fit(y) - fit(x))[0];
    if (best && fit(best) >= 0.003 && fit(best) - fit(id) >= 0.006) { out[i] = best; swaps.push([id, best]); }
  });
  return { perks: out, swaps };
}

// İki seçenek: şampiyonun en çok kullanılan rünü ve karşı takıma göre seçilen rün.
// İkincisi oyuncuların bu eşleşmede kullandığı bir sayfadan başlar, yan rünleri takıma göre değiştirir.
function chooseRunes(g, a, p = { n: 0, cc: [], tank: 0, burst: 0 }, foe = null) {
  const valid = (r) => r?.primary_rune_ids?.length === 4 && r.secondary_rune_ids?.length === 2 && r.stat_mod_ids?.length === 3;
  const perksOf = (r) => [...r.primary_rune_ids, ...r.secondary_rune_ids, ...r.stat_mod_ids];
  const seen = new Map();
  for (const r of [...(g?.runes || []), ...(g?.pages || []).flatMap((x) => x.builds || [])]) if (valid(r) && !seen.has(perksOf(r).join())) seen.set(perksOf(r).join(), r);
  const all = [...seen.values()]; const max = Math.max(1, ...all.map((r) => r.play)); const base = pooled(all);
  const shape = (r, why = {}) => (r ? { primary: r.primary_page_id, secondary: r.secondary_page_id, perks: perksOf(r), winRate: r.play ? r.win / r.play : null, play: r.play, why } : null);
  const popular = byPlay(a.runes).find(valid) || byPlay(all)[0];
  let counter = null;
  if (p.n && max >= 50) {
    const rate = (r, data) => { const f = runeFit(perksOf(r), p, foe); return { r, why: f.why, s: (data ? shrink(r.win, r.play, base, 800) + 0.02 * (r.play / max) : base + 0.02) + f.score }; };
    const best = all.filter((r) => r.play >= Math.max(50, max * 0.1)).map((r) => rate(r, true)).sort((x, y) => y.s - x.s)[0];
    // Yaygın rünü ancak belirgin farkla geçerse değiştir; az maçlık şans yüzünden değil.
    const same = popular && seen.get(perksOf(popular).join());
    const usual = popular && rate(same || popular, !!same);
    counter = best && (!usual || best.s > usual.s + 0.006) ? best : usual && { ...usual, r: popular };
  }
  const out = { popular: shape(popular), counter: counter ? shape(counter.r, counter.why) : null };
  if (out.counter) {
    const used = new Set(all.filter((r) => r.play >= 30).flatMap(perksOf));
    const { perks, swaps } = adapt(out.counter.perks, p, foe, used);
    Object.assign(out.counter, { perks, swaps, why: runeFit(perks, p, foe).why });
  }
  return out.popular || out.counter ? out : null;
}

function rankCounters(counters, st, blocked, limit = 4) {
  return counters.filter((c) => c.play >= 300 && st.champs[c.champion_id] && !blocked.has(c.champion_id))
    .map((c) => ({ id: c.champion_id, winRate: 1 - c.win / c.play, play: c.play, score: 1 - shrink(c.win, c.play, 0.5, 600) }))
    .sort((a, b) => b.score - a.score).slice(0, limit);
}

// Bildiğin şampiyonlar (ustalıktan) arasından, dünya genelinde en çok kazandıranlar.
function rankPool(mastery, position, meta, counters, st, blocked, limit = 2) {
  const vs = new Map(counters.map((c) => [c.champion_id, c]));
  return mastery.slice().sort((a, b) => b.championPoints - a.championPoints)
    .map((m) => ({ champ: st.champs[m.championId], row: meta[position].find((x) => x.champion === st.champs[m.championId]?.en) }))
    .filter((x) => x.champ && x.row && x.row.role_rate >= 0.05).slice(0, 12).filter((x) => !blocked.has(x.champ.id))
    .map(({ champ, row }) => {
      const c = vs.get(champ.id);
      return { id: champ.id, winRate: c ? 1 - c.win / c.play : row.win_rate, play: c ? c.play : row.play, matchup: !!c, score: c ? 1 - shrink(c.win, c.play, 1 - row.win_rate) : shrink(row.win_rate * row.play, row.play) };
    }).sort((a, b) => b.score - a.score).slice(0, limit);
}

// Yasaklama: karşına çıkma ihtimali × kazandırdığı fark. mine: seçeceğin şampiyonun eşleşmeleri (win = senin galibiyetin).
function rankBans(position, meta, mine, st, blocked, limit = 3) {
  const vs = new Map((mine || []).map((c) => [c.champion_id, c]));
  return meta[position].map((row) => {
    const champ = st.byEn[row.champion]; if (!champ || blocked.has(champ.id) || row.role_rate < 0.05) return null;
    const c = vs.get(champ.id); if (mine?.length && !(c?.play >= 300)) return null;
    const wr = c ? 1 - shrink(c.win, c.play, 1 - row.win_rate) : shrink(row.win_rate * row.play, row.play);
    return { id: champ.id, winRate: c ? 1 - c.win / c.play : row.win_rate, play: c ? c.play : row.play, pickRate: row.pick_rate, banRate: row.ban_rate, score: (wr - 0.5) * row.pick_rate };
  }).filter((x) => x && x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

async function recommend(ctx, { st, opgg }) {
  const meta = await opgg.meta();
  const me = st.champs[ctx.me] || null;
  const position = ctx.position || (me ? mainRole(meta, me) : null);
  const enemies = ctx.enemies.map((e) => ({ ...e, champ: st.champs[e.id] })).filter((e) => e.champ);
  const roles = assignRoles(enemies, meta);
  await Promise.all(enemies.map(async (e) => { const x = await opgg.analysis(e.champ.en, roles[e.id] || mainRole(meta, e.champ)).catch(() => null); e.damage = x?.damage_type || null; e.keystone = byPlay(x?.runes)[0]?.primary_rune_ids?.[0] || null; }));
  const opp = position ? enemies.find((e) => e.id === ctx.opponent) || enemies.find((e) => roles[e.id] === position) || null : null;
  const p = profile(enemies, opp?.id);
  const blocked = new Set(ctx.unavailable);
  const out = { position, roles, opponent: opp?.id || null, profile: { n: p.n, ad: p.ad, ap: p.ap, tank: p.tank, heal: p.heal.map((c) => c.id), cc: p.cc.map((c) => c.id) }, counters: [], pool: [], bans: [], team: p, counterBuild: null, popular: null, runes: null, options: [], champ: me?.id || null, errors: [] };
  if (!position) return out;

  let list = [];
  if (opp) {
    const other = meta[position].find((x) => x.champion !== opp.champ.en).champion;
    try { list = (await opgg.guide(opp.champ.en, other, position)).counters; } catch (e) { out.errors.push(`Counter listesi alınamadı: ${e.message}`); }
    out.counters = rankCounters(list, st, blocked);
  } else {
    out.counters = meta[position].filter((x) => x.role_rate >= 0.2 && st.byEn[x.champion] && !blocked.has(st.byEn[x.champion].id)).sort((a, b) => a.rank - b.rank).slice(0, 4)
      .map((x) => ({ id: st.byEn[x.champion].id, winRate: x.win_rate, play: x.play }));
  }
  const owned = ctx.pickable ? new Set(ctx.pickable) : null;
  out.pool = rankPool(ctx.mastery.filter((m) => !owned || owned.has(m.championId)), position, meta, list, st, blocked);

  if (ctx.banning && !ctx.locked) {
    let mine = null;
    if (me) { const other = meta[position].find((x) => x.champion !== me.en).champion; mine = (await opgg.guide(me.en, other, position).catch(() => null))?.counters || null; }
    out.bans = rankBans(position, meta, mine, st, new Set([...blocked, ...(ctx.wanted || []), me?.id]));
    out.bansFor = mine?.length ? me.id : null;
  }

  if (me) {
    const [a, g] = await Promise.all([
      opgg.analysis(me.en, position).catch((e) => { out.errors.push(`Build verisi alınamadı: ${e.message}`); return null; }),
      opp ? opgg.guide(me.en, opp.champ.en, position).catch(() => null) : null,
    ]);
    if (a) {
      out.popular = popularBuild(a, st.items, slotsFor(position));
      out.counterBuild = counterBuild(g, a, st.items, p, slotsFor(position));
      // Rakip belli değilken eşya havuzu, koridorun en sık görülen şampiyonuna karşı oynanan maçlardan genişletilir.
      const usual = g ? null : meta[position].filter((x) => x.champion !== me.en).sort((x, y) => y.play - x.play)[0]?.champion;
      const wide = usual ? await opgg.guide(me.en, usual, position).catch(() => null) : null;
      out.options = require('./builds').buildOptions({ popular: out.popular, counter: out.counterBuild, g, wide, a, champ: me, enemies: enemies.map((e) => e.champ), items: st.items, p, slots: slotsFor(position) });
      const { chooseStarter, similarFoes } = require('./starter');
      const start = (similar) => { out.starter = chooseStarter({ g, a, items: st.items, me, foe: opp?.champ || null, keystone: opp?.keystone, similar }); if (out.starter) for (const b of [out.popular, out.counterBuild, ...out.options.map((o) => o.build)]) if (b) b.starter = out.starter.ids; };
      start([]);
      // Benzer rakiplerin verisi birkaç istek sürer; öneriler onu beklemez, gelince başlangıç eşyası güncellenir. (Arayüze gönderilmez.)
      if (opp) Object.defineProperty(out, 'widen', { enumerable: false, value: async () => { const all = await Promise.all(similarFoes(opp.champ, me, meta[position], st.byEn).map((c) => opgg.guide(me.en, c.en, position).catch(() => null))); start(all.flatMap((x) => x?.starter || [])); } });
      out.tip = woundsTip(out.counterBuild, me, a.damage_type, st.items, p);
      out.runes = chooseRunes(g, a, p, opp && { name: opp.champ.name, keystone: opp.keystone });
      out.foeKeystone = opp?.keystone || null;
      out.spells = byPlay(g?.spells).find((s) => s.play >= 100)?.ids || byPlay(a.summoner_spells)[0]?.ids || [];
      out.skills = byPlay(a.skill_masteries)[0]?.ids || [];
    }
    const m = g?.counters.find((c) => c.champion_id === opp?.id);
    if (m) out.matchup = { winRate: m.win / m.play, play: m.play };
    if (g?.lane) out.lane = { advantage: st.byEn[g.lane.advantage]?.id || null, solo: st.byEn[g.lane.solo]?.id || null, style: g.lane.style };
  }
  return out;
}

module.exports = { recommend, assignRoles, profile, teamFit, traits, counterBuild, popularBuild, chooseRunes, runeFit, rankCounters, rankPool, rankBans, slotsFor, suits, offense, compatible, shrink, mainRole, groupOf, isFinal, LANES };
