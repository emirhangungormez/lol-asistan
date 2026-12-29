// Disk önbelleği: aynı veriyi tekrar tekrar indirmemek ve internet kesilince eldekini göstermek için.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class Cache {
  constructor(dir) { this.dir = dir; this.mem = new Map(); this.pending = new Map(); fs.mkdirSync(dir, { recursive: true }); }
  file(key) { return path.join(this.dir, crypto.createHash('sha1').update(key).digest('hex') + '.json'); }
  read(key) {
    if (this.mem.has(key)) return this.mem.get(key);
    try { const v = JSON.parse(fs.readFileSync(this.file(key), 'utf8')); this.mem.set(key, v); return v; } catch { return null; }
  }
  // ttl süresi dolmadıysa önbellekten, dolduysa kaynaktan; kaynak hata verirse eski veriden döner.
  async get(key, ttl, load) {
    const old = this.read(key);
    if (old && Date.now() - old.at < ttl) return old.value;
    if (this.pending.has(key)) return this.pending.get(key);
    const job = (async () => {
      try {
        const value = await load();
        const rec = { at: Date.now(), value };
        this.mem.set(key, rec);
        fs.promises.writeFile(this.file(key), JSON.stringify(rec)).catch(() => {});
        return value;
      } catch (e) {
        if (old && !e.permanent) return old.value;
        throw e;
      } finally { this.pending.delete(key); }
    })();
    this.pending.set(key, job);
    return job;
  }
  clear() {
    this.mem.clear();
    for (const f of fs.readdirSync(this.dir)) if (/^[0-9a-f]{40}\.json$/.test(f)) fs.rmSync(path.join(this.dir, f), { force: true });
  }
}
module.exports = { Cache };
