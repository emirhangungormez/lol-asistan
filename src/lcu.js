// LoL istemcisinin yerel API'si (LCU) ve oyun içi Live Client API.
// İkisi de yalnızca 127.0.0.1 üzerinde çalışır ve kendinden imzalı sertifika kullanır.
const fs = require('fs');
const https = require('https');
const path = require('path');
const { execFile } = require('child_process');

const RIOT = path.join(process.env.ProgramData || 'C:/ProgramData', 'Riot Games');

function request({ port, path: p, method = 'GET', auth, body, timeout = 4000 }) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = https.request({
      host: '127.0.0.1', port, path: p, method, auth, timeout, rejectUnauthorized: false,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {},
    }, (res) => {
      let s = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (s += d));
      res.on('end', () => {
        let json = null;
        try { json = s ? JSON.parse(s) : null; } catch { /* JSON olmayan yanıt */ }
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(json);
        const e = new Error(json?.message || `HTTP ${res.statusCode}`);
        e.status = res.statusCode;
        reject(e);
      });
    });
    req.on('timeout', () => req.destroy(new Error('zaman aşımı')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// Riot'un kendi kurulum kayıtları: oyun hangi klasöre ya da diske kurulduysa burada yazar.
function installDirs(root = RIOT) {
  const dirs = [];
  try { dirs.push(...Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'RiotClientInstalls.json'), 'utf8')).associated_client || {})); } catch { /* kayıt yok */ }
  try {
    for (const name of fs.readdirSync(path.join(root, 'Metadata')).filter((n) => n.startsWith('league_of_legends.'))) {
      try {
        const m = fs.readFileSync(path.join(root, 'Metadata', name, `${name}.product_settings.yaml`), 'utf8').match(/^product_install_full_path:\s*["']?(.+?)["']?\s*$/m);
        if (m) dirs.push(m[1]);
      } catch { /* bu ürün kurulu değil */ }
    }
  } catch { /* kayıt yok */ }
  return dirs;
}

// Kayıtlar eksikse çalışan istemcinin yoluna bakılır. LeagueClient korumalıdır ve yolunu vermez, LeagueClientUx verir.
function dirFromProcess() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Process LeagueClientUx, LeagueClient -ErrorAction SilentlyContinue | Where-Object Path | Select-Object -First 1 -ExpandProperty Path'],
      { windowsHide: true, timeout: 8000 }, (_e, out) => resolve(out?.trim() ? path.dirname(out.trim()) : null));
  });
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// Birden çok kurulum ya da çökmeden kalmış eski dosya olabilir: çalışan istemcininki, en yenisi seçilir.
function findLock(dirs, isAlive = alive) {
  const found = [];
  for (const dir of new Set(dirs.filter(Boolean).map((d) => path.resolve(d)))) {
    try {
      const file = path.join(dir, 'lockfile'); const [, pid, port, password] = fs.readFileSync(file, 'utf8').split(':');
      if (port && password && isAlive(+pid)) found.push({ dir, port, password, at: fs.statSync(file).mtimeMs });
    } catch { /* istemci burada çalışmıyor */ }
  }
  return found.sort((a, b) => b.at - a.at)[0] || null;
}

class Lcu {
  constructor() { this.creds = null; this.lastProcessLookup = 0; this.extraDir = null; }

  dirs() { return [...installDirs(), 'C:/Riot Games/League of Legends']; }

  async connect() {
    let lock = findLock([...this.dirs(), this.extraDir]);
    // Oyunun yeri biliniyorsa istemci kapalı demektir; arka planda beklerken süreç araması seyrek yapılır.
    const known = !lock && this.dirs().some((d) => fs.existsSync(path.join(d, 'LeagueClient.exe')));
    if (!lock && Date.now() - this.lastProcessLookup > (known ? 300000 : 30000)) {
      this.lastProcessLookup = Date.now();
      this.extraDir = (await dirFromProcess()) || this.extraDir;
      lock = findLock([this.extraDir]);
    }
    if (!lock) { this.creds = null; return false; }
    this.creds = { port: lock.port, auth: `riot:${lock.password}` };
    this.dir = lock.dir;
    return true;
  }

  // Oyun tam ekran (exclusive) modundaysa üstüne hiçbir pencere çizilemez.
  exclusiveFullscreen() {
    try { return /^WindowMode=0\s*$/m.test(fs.readFileSync(path.join(this.dir, 'Config', 'game.cfg'), 'utf8')); } catch { return false; }
  }

  call(method, p, body) {
    if (!this.creds) return Promise.reject(new Error('istemci bağlı değil'));
    return request({ ...this.creds, path: p, method, body });
  }
  get(p) { return this.call('GET', p); }
  async tryGet(p, fallback = null) { try { return await this.get(p); } catch { return fallback; } }
}

const live = (p) => request({ port: 2999, path: `/liveclientdata/${p}`, timeout: 1500 });

module.exports = { Lcu, live, installDirs, findLock };
