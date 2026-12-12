// Audit probe: random walk across two rungs, the dispatch, and direct donations.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, alloc, M } from './world';

function rng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('audit: random walk over two rungs and the dispatch stays conserved', async function () {
  const w = await world();
  const { X, Y, Z, EXTRA, D, R, BOOK, DISPATCH, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const rungs = [R[1000], R[2500]];
  const holders = [X, Y, Z, EXTRA[0], EXTRA[1], D];
  const next = rng(777001);
  const supply0 = BigInt(String(read('mock-mia', 'get-total-supply')).match(/u(\d+)/)![1]!);

  function conserved(label: string) {
    const held = holders.reduce(function s(acc, a) { return acc + mia(a); }, 0n);
    const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
    const supply = BigInt(String(read('mock-mia', 'get-total-supply')).match(/u(\d+)/)![1]!);
    const total = held + mia(BOOK) + rungs.reduce(function s(acc, r) { return acc + mia(r); }, 0n);
    if (total !== supply) throw new Error(`${label}: MIA ${total} != ${supply}`);
    if (supply + burned !== supply0) throw new Error(`${label}: supply/burn mismatch`);
  }

  let ops = 0;
  for (let i = 0; i < 200; i++) {
    const who = holders[Math.floor(next() * holders.length)]!;
    const roll = next();
    const r = rungs[Math.floor(next() * rungs.length)]!;
    if (roll < 0.25) {
      const amount = BigInt(Math.floor(next() * 3_000_000) + 1000) * M;
      w.raw(who, r, 'deposit', [Cl.uint(amount)]);
    } else if (roll < 0.32) {
      const amount = BigInt(Math.floor(next() * 1_000_000) + 1000) * M;
      w.raw(who, DISPATCH, 'deposit', [Cl.uint(amount), alloc([[r, amount]])]);
    } else if (roll < 0.45) {
      w.raw(who, r, 'withdraw', [Cl.uint(BigInt(Math.floor(next() * 2_000_000) + 1) * M)]);
    } else if (roll < 0.52) {
      w.raw(who, r, 'claim', []);
    } else if (roll < 0.60) {
      w.raw(who, r, 'sync', []);
    } else if (roll < 0.67) {
      // donation straight into the rung, like a stray transfer
      const amount = BigInt(Math.floor(next() * 50_000) + 1) * M;
      w.raw(who, 'mock-mia', 'transfer', [Cl.uint(amount), Cl.principal(who), Cl.principal(r), Cl.none()]);
    } else {
      const book = field(offer(r), 'amount') ?? 0n;
      if (book > 0n) {
        const budget = ask(book, par(), 1000) * BigInt(Math.floor(next() * 40) + 1) / 100n;
        if (budget > 0n) {
          w.sendStx(budget, BOOK);
          w.raw(X, BOOK, 'cross-book');
          w.advance(2);
        }
      }
    }
    ops++;
    if (i % 10 === 9) conserved(`after op ${i + 1}`);
  }
  conserved('final');
  console.info(`two-rung walk: ${ops} ops ok, rung0=${mia(rungs[0])} rung1=${mia(rungs[1])}`);
  check('the walk did something', ops, 200);
  console.info(`audit random2: ${w.count()} checks`);
});
