// Hangi maçta hangi build seçilmişti ve gerçekten alındı mı? Yalnızca bu bilgisayarda tutulur.
const fs = require('fs'); const path = require('path');
const { isFinal } = require('./engine'); const { norm } = require('./buildorder');
class BuildLog {
  constructor(dir) { this.file = path.join(dir, 'secimler.json'); this.games = {}; try { this.games = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* ilk kez */ } }
  // Maç sürerken her değişimde yazılır; son hali maçın sonucuyla eşleşir.
  note(gameId, pick, build, owned, items) {
    if (!gameId || !build) return;
    const plan = new Set([...build.core, ...build.late].map(norm)); const done = [...new Set(owned.filter((i) => isFinal(items[i])).map(norm))];
    const now = { pick, done: done.length, hit: done.filter((i) => plan.has(i)).length }; const old = this.games[gameId];
    if (old && old.pick === now.pick && old.done === now.done && old.hit === now.hit) return;
    this.games[gameId] = now; fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.yeni', JSON.stringify(this.games)); fs.renameSync(this.file + '.yeni', this.file);
  }
  // Bitirdiği eşyaların en az %60'ı seçilen build'dense o build oynanmış sayılır.
  of(gameId) { const x = this.games[gameId]; return x ? { ...x, played: x.done > 0 && x.hit / x.done >= 0.6 } : null; }
  results(games) {
    const out = {};
    for (const g of games) { const x = this.of(g.id); if (!x?.played) continue; const o = out[x.pick] || (out[x.pick] = { id: x.pick, n: 0, w: 0 }); o.n++; if (g.win) o.w++; }
    return Object.values(out).sort((a, b) => b.n - a.n);
  }
}
module.exports = { BuildLog };
