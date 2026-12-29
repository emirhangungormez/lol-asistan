// İstemcinin açılıp kapandığını anlar. Kısa bağlantı kopmaları açılış sayılmaz, yoksa kapatılan pencere geri gelirdi.
const GRACE = 8000;
class Presence {
  constructor() { this.open = false; this.downSince = null; }
  step(connected, now = Date.now()) {
    if (connected) { this.downSince = null; if (this.open) return null; this.open = true; return 'open'; }
    if (!this.open) return null;
    this.downSince ??= now;
    if (now - this.downSince < GRACE) return null;
    this.open = false; this.downSince = null; return 'close';
  }
}
module.exports = { Presence, GRACE };
