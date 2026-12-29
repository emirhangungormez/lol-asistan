// Testleri görünmez pencerede çalıştırır: electron test/gizli.js <test.js> [argümanlar]. Oyun açıkken ekranı ve klavyeyi rahatsız etmez, gerçek istemciye yazmaz.
const Module = require('module'); const path = require('path'); const real = require('electron');
class Hidden extends real.BrowserWindow {
  constructor(o) { super({ ...o, show: false, alwaysOnTop: false, webPreferences: { ...o.webPreferences, offscreen: true } }); this.fakeVisible = o.show !== false; this.fixedTitle = o.title; Hidden.list.push(this); }
  static list = []; static getAllWindows() { return Hidden.list.filter((w) => !w.isDestroyed()); }
  show() { this.fakeVisible = true; } showInactive() { this.fakeVisible = true; } hide() { this.fakeVisible = false; } moveTop() {} focus() {} setAlwaysOnTop() {} isVisible() { return this.fakeVisible; } getTitle() { return this.fixedTitle; }
}
const fake = Object.create(null, { ...Object.getOwnPropertyDescriptors(real), BrowserWindow: { value: Hidden, enumerable: true }, Tray: { value: class { setToolTip() {} on() {} setContextMenu() {} destroy() {} }, enumerable: true }, globalShortcut: { value: { register() {}, unregisterAll() {} }, enumerable: true } });
const load = Module._load; Module._load = function (n, ...a) { return n === 'electron' ? fake : load.call(this, n, ...a); };
const { Lcu } = require('../src/lcu'); const call = Lcu.prototype.call;
Lcu.prototype.call = function (m, p, b) { if (m !== 'GET') return Promise.reject(new Error('testte yazma kapalı')); return p.endsWith('gameflow-phase') ? Promise.resolve('None') : call.call(this, m, p, b); };
const i = process.argv.findIndex((a) => a.endsWith('gizli.js')); const t = process.argv[i + 1]; process.argv.splice(i + 1, 1);
require(path.join(__dirname, path.basename(t)));
