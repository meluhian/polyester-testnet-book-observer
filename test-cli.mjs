import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
const root = fileURLToPath(new URL('.', import.meta.url));
const run = (...args) => spawnSync(process.execPath, ['rest-book.mjs', ...args], { cwd: root, encoding: 'utf8' });
const path = 'fixtures/book-two-sided.json';

test('entry point prints scope and both command modes', () => {
  const r = run('--help');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /read-only/);
  assert.match(r.stdout, /--live/);
});
test('saved snapshot reports exact prices, identity, timestamp, and provenance', () => {
  const r = run(path, 'BTC-USDT', '2');
  assert.equal(r.status, 0, r.stderr);
  const b = JSON.parse(r.stdout);
  assert.equal(b.state, 'two-sided');
  assert.equal(b.source, 'local snapshot (origin not verified)');
  assert.equal(b.spread, '1.000000000');
  assert.equal(b.buyDepthVwapTruncated, '100.561728394');
  assert.equal(b.sellDepthVwapTruncated, '98.561728394');
  assert.equal(b.bookSeq, '9007199254740993');
  assert.equal(b.bookEpoch, '3');
  assert.equal(b.snapshotTime, '2026-01-01T00:00:00.000Z');
});
test('unavailable has no quotes or timestamp, and may omit legacy epoch', () => {
  const r = run('fixtures/book-unavailable.json');
  assert.equal(r.status, 0, r.stderr);
  const b = JSON.parse(r.stdout);
  assert.equal(b.state, 'unavailable');
  assert.equal(b.bookEpoch, null);
  assert.equal(b.bookSeq, '0');
  assert.equal(b.snapshotTime, null);
  assert.equal(Object.hasOwn(b, 'bestBid'), false);
});
test('missing displayed depth is null, not zero or an inferred fill', () => {
  const r = run(path, 'BTC-USDT', '4');
  assert.equal(r.status, 0, r.stderr);
  const b = JSON.parse(r.stdout);
  assert.equal(b.buyDepthVwapTruncated, null);
  assert.equal(b.sellDepthVwapTruncated, null);
});
test('mismatched expected symbol fails closed', () => {
  const r = run(path, 'ETH-USDT');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Unexpected market/);
  assert.equal(r.stdout, '');
});
test('invalid live args stop before any public GET', () => {
  for (const [args, pattern] of [
    [['--live', 'BTC-USDT', '1e-4'], /Invalid decimal/],
    [['--live', 'BTC/USDT'], /Expected a market symbol/],
    [['--live', 'BTC-USDT', '1', 'unused'], /Invalid usage/],
  ]) {
    const r = run(...args);
    assert.equal(r.status, 1);
    assert.match(r.stderr, pattern);
    assert.equal(r.stdout, '');
  }
});
