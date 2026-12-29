const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { installDirs, findLock } = require('../src/lcu');
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lol-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const lock = (dir, pid, port, at) => { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'lockfile'); fs.writeFileSync(f, `LeagueClient:${pid}:${port}:gizli:https`); if (at) fs.utimesSync(f, at, at); return dir; };

test('kurulum klasörü Riot kayıtlarından okunur, Türkçe karakter ve boşluk sorun olmaz', (t) => {
  const r = tmp(t); const m = path.join(r, 'Metadata', 'league_of_legends.live'); fs.mkdirSync(m, { recursive: true }); fs.mkdirSync(path.join(r, 'Metadata', 'league_of_legends.pbe'));
  fs.writeFileSync(path.join(r, 'RiotClientInstalls.json'), JSON.stringify({ associated_client: { 'D:/Oyunlarım/League of Legends/': 'x' } }));
  fs.writeFileSync(path.join(m, 'league_of_legends.live.product_settings.yaml'), 'a: 1\r\nproduct_install_full_path: "E:/Şey Oyun/League of Legends"\r\nproduct_install_root: "E:/Şey Oyun"\r\n');
  assert.deepEqual(installDirs(r), ['D:/Oyunlarım/League of Legends/', 'E:/Şey Oyun/League of Legends']); assert.deepEqual(installDirs(path.join(r, 'yok')), []);
});
test('çökmeden kalan eski kilit dosyası atlanır, çalışan istemci seçilir', (t) => {
  const r = tmp(t); const old = lock(path.join(r, 'eski'), 1, 111); const now = lock(path.join(r, 'Oyunlarım', 'LoL'), 2, 222);
  assert.equal(findLock([old, now, null], (p) => p === 2).port, '222'); assert.equal(findLock([old], () => false), null); assert.equal(findLock([path.join(r, 'yok')]), null);
});
test('iki istemci açıksa en son açılan seçilir', (t) => {
  const r = tmp(t); const a = lock(path.join(r, 'a'), 1, 111, 1000); const b = lock(path.join(r, 'b'), 2, 222, 2000); assert.equal(findLock([a, b], () => true).port, '222');
});
