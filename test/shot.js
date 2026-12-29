// Arayüz denetimi: electron test/shot.js <çıktı klasörü> <genişlik> [--demo]
const { app } = require('electron'); const fs = require('fs'); const path = require('path');
const demo = process.argv.includes('--demo');
const [out, width] = process.argv.slice(2).filter((a) => !a.startsWith('--')); const name = `${width}${demo ? '-demo' : ''}${process.argv.includes('--ayar') ? '-ayar' : ''}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.setPath('userData', path.join(out, `profil-${name}`));
app.once('browser-window-created', (_e, w) => {
  w.webContents.on('console-message', (e) => console.log('KONSOL', e.message));
  w.webContents.once('did-finish-load', async () => {
    const js = (s) => w.webContents.executeJavaScript(s);
    const ready = demo ? "document.querySelectorAll('.option').length>=3 && !document.querySelector('main.loading')" : "!!document.querySelector('.stats')";
    const end = Date.now() + 25000;
    while (!(await js(ready)) && Date.now() < end) await wait(200);
    if (demo) { await js("api.act('runeMode','counter')"); await wait(300); }
    if (process.argv.includes('--ayar')) { await js("[...document.querySelectorAll('header button')].find((b) => b.textContent === 'Ayarlar').click()"); await wait(300); const sh = require('electron').shell; const old = sh.openExternal; let url = null; sh.openExternal = async (u) => { url = u; }; if (sh.openExternal !== old) { await js("document.querySelector('.steps .link').click()"); await wait(300); } console.log('bağlantı', url); }
    w.setContentSize(+width, 900); await wait(200);
    w.setContentSize(+width, Math.min((await js('document.documentElement.scrollHeight')) + 10, 2400));
    while (!(await js('[...document.images].every(i=>i.complete)')) && Date.now() < end) await wait(100);
    await wait(400);
    console.log(name, 'hazır:', process.argv.includes('--ayar') ? await js("document.querySelectorAll('.switch').length === 8") : await js(ready), 'yatay taşma:', await js('document.documentElement.scrollWidth-innerWidth'), 'kırık resim:', await js('[...document.images].filter(i=>!i.naturalWidth).length'));
    fs.writeFileSync(path.join(out, `${name}.png`), (await w.webContents.capturePage()).toPNG()); app.quit();
  });
});
require('../main.js');
