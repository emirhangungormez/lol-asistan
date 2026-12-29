// Panel görüntüleri: electron test/overlay-shot.js <çıktı klasörü> --demo
const { app, BrowserWindow } = require('electron'); const fs = require('fs'); const path = require('path');
const out = process.argv[2]; app.setPath('userData', path.join(out, 'profil-panel'));
app.whenReady().then(async () => {
  const end = Date.now() + 25000; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const [name, sel] of [['build', '.opt'], ['duel', '.duel']]) {
    let o;
    while (Date.now() < end) { o = BrowserWindow.getAllWindows().find((w) => w.getTitle().endsWith(name)); if (o && await o.webContents.executeJavaScript(`!!document.querySelector('${sel}') && [...document.images].every(i=>i.complete&&i.naturalWidth)`).catch(() => false)) break; await wait(150); }
    await wait(250); const r = await o.webContents.executeJavaScript('(()=>{const b=document.getElementById("p").getBoundingClientRect();return {ust:b.top,alt:b.bottom,sag:b.right,W:innerWidth,H:innerHeight}})()');
    console.log(name, 'görünür:', o.isVisible(), 'üstte:', o.isAlwaysOnTop(), 'konum:', o.getPosition().join(), JSON.stringify(r));
    await o.webContents.insertCSS('html{background:linear-gradient(120deg,#4d6b3a,#8a7a52)!important}'); await wait(150);
    fs.writeFileSync(path.join(out, `panel-${name}.png`), (await o.webContents.capturePage()).toPNG());
  }
  app.quit();
});
require('../main.js');
