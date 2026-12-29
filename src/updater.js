// Kendini güncelleme: GitHub'daki son sürümü arka planda indirir. Maçta ya da şampiyon seçiminde asla yeniden başlatmaz.
const BUSY = ['ReadyCheck', 'Matchmaking', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect', 'WaitingForStats'];
const EVERY = 3 * 3600e3;
class Updater {
  // engine: electron-updater'ın autoUpdater'ı. onReady(sürüm): indirme bitti. now: test için saat.
  constructor(engine, onReady, now = Date.now) {
    Object.assign(this, { engine, now, ready: null, at: -Infinity, busy: false, installing: false });
    engine.autoDownload = true; engine.autoInstallOnAppQuit = true; engine.logger = null;
    engine.on('update-downloaded', (i) => { this.ready = i.version; onReady(i.version); });
    engine.on('error', () => {}); // internet yoksa bir sonraki denemede bakılır
  }
  async check() {
    if (this.ready || this.busy || this.now() - this.at < EVERY) return;
    this.busy = true; this.at = this.now();
    try { const r = await this.engine.checkForUpdates(); await r?.downloadPromise; } catch { this.at = this.now() - EVERY + 10 * 60e3; } finally { this.busy = false; }
  }
  can(phase) { return !!this.ready && !this.installing && !BUSY.includes(phase); }
  install(phase) { if (!this.can(phase)) return false; this.installing = true; this.engine.quitAndInstall(true, true); return true; }
}
module.exports = { Updater };
