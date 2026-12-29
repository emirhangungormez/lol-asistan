// Sıradaki eşya: önerilen build, eldeki eşyalar ve altına göre.
const SAME = { 3042: 3004, 3040: 3003, 3121: 3119 }; // kendiliğinden dönüşen eşyalar
const norm = (id) => SAME[id] || id;

// Eldeki parçalar düşüldükten sonra kalan altın. "inv" tüketilir.
function costLeft(id, inv, items) {
  const at = inv.indexOf(norm(id)); if (at >= 0) { inv.splice(at, 1); return 0; }
  const it = items[id]; if (!it) return 0;
  const from = it.from.map(Number).filter((x) => items[x]);
  return Math.max(0, it.gold - from.reduce((s, x) => s + items[x].gold, 0)) + from.reduce((s, x) => s + costLeft(x, inv, items), 0);
}

function buildOrder(build, owned, gold, items) {
  if (!build) return null;
  const inv = owned.map(norm);
  const [first, ...rest] = build.core;
  // Gözyaşı, dönüştüğü eşya alındıysa tamamlanmış sayılır.
  const has = (id) => inv.includes(norm(id)) || (id === 3070 && inv.some((x) => [3003, 3004, 3119].includes(x)));
  const order = [first, build.boots, ...rest, ...build.late].filter(Boolean).map((id) => ({ id, have: has(id) }));
  const start = !inv.length && build.starter.length > 0;
  const next = start ? null : order.find((x) => !x.have)?.id || null;
  let parts = []; let left = 0;
  if (next) {
    left = costLeft(next, inv.slice(), items);
    const bag = inv.slice();
    parts = items[next].from.map(Number).filter((x) => items[x]).map((id) => { const i = bag.indexOf(id); if (i >= 0) bag.splice(i, 1); return { id, have: i >= 0 }; });
  }
  return { start: start ? build.starter : null, order, next, parts, left, missing: gold == null ? null : Math.max(0, Math.ceil(left - gold)) };
}
module.exports = { buildOrder, costLeft, norm };
