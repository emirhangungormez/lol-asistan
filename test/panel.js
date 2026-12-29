// Panel düğmeleri: electron test/panel.js <geçici klasör> --demo. Fare konumu taklit edilir, gerçek fareye dokunmaz.
const { app, BrowserWindow, screen } = require('electron'); const path = require('path'); const fs = require('fs');
const out = process.argv[2]; const dir = path.join(out, `profil-dugme-${Date.now()}`); app.setPath('userData', dir);
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'tamam' : 'HATA ', n, x); if (!v) bad++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  let cur = { x: 900, y: 600 }; screen.getCursorScreenPoint = () => ({ ...cur });
  const end = Date.now() + 25000; const until = async (f) => { while (Date.now() < end) { if (await f()) return true; await wait(60); } return false; };
  for (const name of ['build', 'duel']) {
    let o; await until(async () => { o = BrowserWindow.getAllWindows().find((w) => w.getTitle().endsWith(name)); return o && o.isVisible() && o.webContents.executeJavaScript("document.querySelectorAll('#p > *').length>=3"); });
    const ign = []; const real = o.setIgnoreMouseEvents.bind(o); o.setIgnoreMouseEvents = (v) => { ign.push(v); real(v); };
    const js = (s) => o.webContents.executeJavaScript(s); const mid = (s) => js(`(()=>{const r=document.querySelector('${s}').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
    const to = async (p) => { const [x, y] = o.getPosition(); cur = { x: x + p.x, y: y + p.y }; await wait(80); };
    const ev = (type, p) => o.webContents.sendInputEvent({ type, ...p, button: 'left', clickCount: 1 }); const click = async (s) => { const p = await mid(s); await to(p); ev('mouseDown', p); ev('mouseUp', p); await wait(150); };
    const h0 = await js('document.getElementById("p").offsetHeight'); fs.writeFileSync(path.join(out, `dugme-${name}.png`), (await o.webContents.capturePage()).toPNG());
    const g = await mid('.grip'); await to(g); ok(`${name}: şeritte fare yakalanır`, ign.at(-1) === false);
    const [x0, y0] = o.getPosition(); ev('mouseDown', g); await wait(80); cur = { x: cur.x - 120, y: cur.y + (name === 'duel' ? 90 : -90) }; await wait(120); ev('mouseUp', g); await wait(150);
    const [x1, y1] = o.getPosition(); ok(`${name}: sürüklenir`, x1 - x0 === -120 && Math.abs(y1 - y0) === 90, `${x1 - x0},${y1 - y0}`);
    cur = { x: 5, y: 500 }; await wait(120); ok(`${name}: bırakınca durur, tıklama oyuna geçer`, o.getPosition()[0] === x1 && ign.at(-1) === true);
    ok(`${name}: yeri kaydedilir`, JSON.parse(fs.readFileSync(path.join(dir, 'ayarlar.json'))).panelPos[name].x === x1);
    await to({ x: 60, y: name === 'build' ? o.getSize()[1] - 20 : 55 }); ok(`${name}: gövde tıklamayı oyuna geçirir`, ign.at(-1) === true);
    if (name === 'build') { const i = await js("[...document.querySelectorAll('.opt')].findIndex((b) => b.textContent.includes('En çok hasar'))+1"); await click(`.opt:nth-child(${i})`); ok('build: tıklanan build seçilir ve kaydedilir', ign.at(-1) === false && await js("document.querySelector('.opt.on').textContent.includes('En çok hasar')") && JSON.parse(fs.readFileSync(path.join(dir, 'ayarlar.json'))).buildPick === 'damage'); await wait(100); fs.writeFileSync(path.join(out, 'secili-build.png'), (await o.webContents.capturePage()).toPNG()); }
    const hB = await js('document.getElementById("p").offsetHeight'); await click('.strip button'); const h1 = await js('document.getElementById("p").offsetHeight'); ok(`${name}: küçülür`, h1 < hB * (name === 'duel' ? 0.75 : 0.6), `${h0} -> ${h1}`); fs.writeFileSync(path.join(out, `kucuk-${name}.png`), (await o.webContents.capturePage()).toPNG());
    if (name === 'build') { ok('build: küçükken yalnızca seçilen görünür', await js("!document.querySelector('.opt') && document.querySelector('.grip').textContent.includes('En çok hasar') && document.querySelectorAll('.order .step').length >= 6")); }
    await click('.strip button'); ok(`${name}: yeniden açılır`, (await js('document.getElementById("p").offsetHeight')) === hB);
    await click('.strip button:last-child'); ok(`${name}: kapanır`, !o.isVisible());
    const o2 = BrowserWindow.getAllWindows().find((v) => v.getTitle().endsWith(name === 'build' ? 'duel' : 'build'));
    await wait(200); await o2.webContents.executeJavaScript("document.querySelector('.reopen').click()"); await wait(200); ok(`${name}: diğer panelden geri açılır`, o.isVisible());
    const w = BrowserWindow.getAllWindows().find((v) => v.getTitle() === 'LoL Asistan'); await w.webContents.executeJavaScript(`api.act('panel',{name:'${name}',on:false})`); await wait(100); await w.webContents.executeJavaScript(`api.act('panel',{name:'${name}',on:true})`); await wait(100); ok(`${name}: uygulamadan geri açılır`, o.isVisible());
  }
  app.exit(bad ? 1 : 0);
});
require('../main.js');
