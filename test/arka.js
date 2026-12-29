// Oyunla birlikte açılma: electron test/gizli.js arka.js <klasör>. Sahte istemci, kayıt defterine yazmaz.
const { app } = require('electron'); const fs = require('fs'); const path = require('path'); const { Lcu } = require('../src/lcu');
const dir = path.join(process.argv[2], 'profil-arka'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'ayarlar.json'), JSON.stringify({ autoStart: true })); app.setPath('userData', dir); process.argv.push('--arka');
let up = false; Lcu.prototype.connect = async function () { this.creds = up ? {} : null; return up; }; Lcu.prototype.call = async function (m, p) { if (!up) { this.creds = null; throw new Error('kapalı'); } return p.endsWith('gameflow-phase') ? 'None' : null; };
let bad = 0; const ok = (n, v) => { console.log(v ? 'tamam' : 'HATA ', n); if (!v) bad++; }; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 9000) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return true; await wait(100); } return false; };
app.once('browser-window-created', (_e, w) => w.webContents.once('did-finish-load', async () => {
  await wait(4000); ok('istemci kapalıyken pencere gizli bekler', !w.isVisible());
  up = true; ok('istemci açılınca pencere gelir', await until(() => w.isVisible()));
  w.close(); await wait(300); ok('kapatınca çıkmaz, arka plana geçer', !w.isDestroyed() && !w.isVisible());
  await wait(3500); ok('istemci hâlâ açıkken kendiliğinden geri gelmez', !w.isVisible());
  up = false; await wait(13000); up = true; ok('istemci yeniden açılınca tekrar gelir', await until(() => w.isVisible()));
  up = false; ok('istemci kapanınca arka plana geçer', await until(() => !w.isVisible(), 15000));
  app.once('will-quit', () => { console.log('tamam çıkış çalışır'); process.exitCode = bad ? 1 : 0; }); app.quit();
}));
require('../main.js');
