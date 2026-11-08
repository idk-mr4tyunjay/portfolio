const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const filename = require('node:path').resolve('src/lib/alpine-motion.ts');
const source = fs.existsSync(filename) ? fs.readFileSync(filename, 'utf8') : 'export const descentState = () => ({});';
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS });
const mod = new Module(filename); mod._compile(compiled, filename);
const { descentState } = mod.exports;

test('opening retains the mountain and ends with a white readable work area', () => {
  assert.equal(descentState(0, false).mountain, 1);
  assert.equal(descentState(1, false).mountain, 0);
  assert.equal(descentState(1, false).white, 1);
  assert.equal(descentState(1, false).copy, 0);
});
test('reverse scrolling returns the same pose without timeline history', () => {
  const a = descentState(0.52, false); descentState(0.9, false);
  assert.deepEqual(descentState(0.52, false), a);
  for (let p = 0; p <= 1; p += 0.01) {
    const s = descentState(p, false);
    assert.ok(Object.values(s).every(v => Number.isFinite(v) && v >= 0 && v <= 1));
    assert.ok(s.white >= descentState(p - 0.01, false).white);
  }
});
test('out-of-range and invalid positions have safe deterministic poses', () => {
  assert.deepEqual(descentState(-5, false), descentState(0, false));
  assert.deepEqual(descentState(7, false), descentState(1, false));
  assert.deepEqual(descentState(NaN, false), descentState(0, false));
});
test('reduced motion suppresses travel while keeping the opening visible', () => {
  assert.equal(descentState(0.5, true).fall, 0);
  assert.equal(descentState(0, true).copy, 1);
});
