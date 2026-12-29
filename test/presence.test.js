const test = require('node:test'); const assert = require('node:assert/strict'); const { Presence } = require('../src/presence');
test('istemci açılınca bir kez açılır, kısa kopmada yeniden açılmaz', () => {
  const p = new Presence(); assert.equal(p.step(false, 0), null); assert.equal(p.step(true, 1000), 'open'); assert.equal(p.step(true, 2000), null);
  assert.equal(p.step(false, 3000), null); assert.equal(p.step(true, 5500), null); assert.equal(p.step(false, 6000), null); assert.equal(p.step(false, 15000), 'close'); assert.equal(p.step(false, 16000), null); assert.equal(p.step(true, 20000), 'open');
});
