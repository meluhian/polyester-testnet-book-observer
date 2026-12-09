#!/usr/bin/env node
import { open } from 'node:fs/promises';
import { analyze } from './polyester-public-book/snapshot.mjs';

const BASE = 'https://api.testnet.polyester.com';
const LIVE_DEPTH = '5';
const LIMIT_BYTES = 128 * 1024;
const MAX_UINT64 = (1n << 64n) - 1n;
const HELP = [
  'Polyester Testnet order-book observer (read-only)',
  '',
  '  polyester-book <snapshot.json> [symbol=BTC-USDT] [base-size=0.01]',
  '  polyester-book --live [symbol=BTC-USDT] [base-size=0.01]',
  '  polyester-book --help',
  '',
  'Run directly with: node rest-book.mjs ...',
  'Reads one fixed HTTPS Testnet snapshot (--live) or local JSON; no orders.',
  'Decimal base size must be positive and have at most nine fractional places.',
].join('\n');

function uint64(value, label) {
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value) || BigInt(value) > MAX_UINT64) {
    throw new Error('Invalid ' + label + ': expected uint64 decimal string');
  }
  return value;
}

function parse(bytes) {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('Expected one UTF-8 JSON snapshot');
  }
}

async function getLive(symbol) {
  let r;
  try {
    r = await fetch(BASE + '/v1/orderbook/' + symbol + '?depth=' + LIVE_DEPTH, {
      method: 'GET',
      signal: AbortSignal.timeout(12_000),
      redirect: 'error',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new Error('Public Testnet REST request failed (network, timeout, or redirect)');
  }
  if (!r.ok) {
    await r.body?.cancel().catch(() => {});
    throw new Error('Public Testnet REST HTTP ' + r.status);
  }
  if (!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type') ?? '') || !r.body) {
    await r.body?.cancel().catch(() => {});
    throw new Error('Expected an application/json Testnet response');
  }
  const reader = r.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > LIMIT_BYTES) throw new Error('Response exceeds the snapshot size limit');
      chunks.push(next.value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (length > LIMIT_BYTES) throw error;
    throw new Error('Public Testnet REST response interrupted or timed out');
  } finally {
    reader.releaseLock();
  }
  return parse(Buffer.concat(chunks, length));
}

async function getSaved(path) {
  const f = await open(path, 'r').catch(() => { throw new Error('Could not open saved snapshot'); });
  try {
    const s = await f.stat();
    if (!s.isFile() || s.size > LIMIT_BYTES) throw new Error('Saved snapshot must be a regular file no larger than 128 KiB');
    const bytes = Buffer.alloc(LIMIT_BYTES + 1);
    let total = 0;
    while (total < bytes.length) {
      const { bytesRead } = await f.read(bytes, total, bytes.length - total, null);
      if (!bytesRead) break;
      total += bytesRead;
    }
    if (total > LIMIT_BYTES) throw new Error('Saved snapshot exceeds the snapshot size limit');
    return parse(bytes.subarray(0, total));
  } finally {
    await f.close();
  }
}

function levels(side, label) {
  if (!Array.isArray(side)) throw new Error('Missing ' + label);
  return side.map(x => {
    if (!Array.isArray(x) || x.length !== 2) throw new Error('Invalid REST level in ' + label);
    return { price: x[0], qty: x[1] };
  });
}

function response(raw, symbol, size, live) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Expected an object snapshot');
  if (raw.symbol !== symbol) throw new Error('Unexpected market');
  if (typeof raw.available !== 'boolean') throw new Error('Missing book availability');
  const bookSeq = uint64(raw.bookSeq, 'bookSeq');
  const bookEpoch = Object.hasOwn(raw, 'bookEpoch') ? uint64(raw.bookEpoch, 'bookEpoch') : null;
  const depth = Object.hasOwn(raw, 'depth') ? uint64(raw.depth, 'depth') : null;
  if (live && depth !== null && depth !== LIVE_DEPTH) throw new Error('Unexpected response depth');
  if (!Number.isSafeInteger(raw.ts) || raw.ts < 0 || raw.ts > 8_640_000_000_000_000 || (raw.available && raw.ts === 0)) {
    throw new Error('Invalid snapshot timestamp');
  }
  const bids = levels(raw.bids, 'bids'), asks = levels(raw.asks, 'asks');
  if (!raw.available && (bids.length || asks.length)) throw new Error('Unavailable snapshot returned levels');
  if (depth !== null && (BigInt(bids.length) > BigInt(depth) || BigInt(asks.length) > BigInt(depth))) {
    throw new Error('More levels than the reported depth');
  }
  if (live && (bids.length > 5 || asks.length > 5)) throw new Error('More levels than requested');
  return {
    source: live ? 'official Polyester Testnet REST' : 'local snapshot (origin not verified)',
    mode: live ? 'live' : 'saved snapshot',
    symbol,
    bookEpoch,
    bookSeq,
    depth,
    snapshotTime: raw.ts === 0 ? null : new Date(raw.ts).toISOString(),
    ...analyze({ available: raw.available, bookSeq, bids, asks }, size),
  };
}

(async () => {
  const args = process.argv.slice(2);
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    console.log(HELP);
    return;
  }
  const [input, symbol = 'BTC-USDT', size = '0.01'] = args;
  if (!input || args.length > 3 || (input.startsWith('-') && input !== '--live')) {
    throw new Error('Invalid usage. Run with --help.');
  }
  if (!/^[A-Z0-9]{1,16}-[A-Z0-9]{1,16}$/.test(symbol)) throw new Error('Expected a market symbol such as BTC-USDT');
  // Check size before attempting any network read.
  analyze({ available: false }, size);
  const live = input === '--live';
  const raw = live ? await getLive(symbol) : await getSaved(input);
  console.log(JSON.stringify(response(raw, symbol, size, live), null, 2));
})().catch(error => {
  console.error('polyester-book: ' + (error instanceof Error ? error.message : 'Invalid snapshot'));
  process.exitCode = 1;
});
