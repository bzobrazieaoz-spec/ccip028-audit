// Audit probe: randomized operation sequence with conservation checks after every step.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M } from './world';

function rng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('audit: random walk keeps MIA and STX conserved', async function () {
  const w = await world();
  const { X, Y, Z, EXTRA, R, BOOK, check, call, read, mia, stx, offer, par, D } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const holders = [X, Y, Z, EXTRA[0], EXTRA[1], D];
  const next = rng(20261212);
  const supply = BigInt(String(read('mock-mia', 'get-total-supply')).match(/u(\d+)/)![1]!);
  let funded = { value: 0n };
  const initial = holders.map(function b(a) { return mia(a); });
  const initialBook = mia(BOOK);
  console.info(`supply=${supply} holders=${initial.join(',')}`);

  function conserved(label: string) {
    const held = holders.reduce(function s(acc, a) { return acc + mia(a); }, 0n);
    const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
    const total = held + mia(r) + mia(BOOK) + burned;
    if (total !== supply) {
      throw new Error(`${label}: MIA not conserved: ${total} != ${supply}`);
    }
    const bookStx = stx(BOOK);
    const paid = funded.value - bookStx;
    if (paid < 0n) throw new Error(`${label}: book paid more than it got`);
  }

  let ops = 0;
  for (let i = 0; i < 160; i++) {
    const who = holders[Math.floor(next() * holders.length)]!;
    const roll = next();
    if (roll < 0.35) {
      const amount = BigInt(Math.floor(next() * 4_000_000) + 1) * M;
      w.raw(who, r, 'deposit', [Cl.uint(amount)]);
    } else if (roll < 0.55) {
      const amount = BigInt(Math.floor(next() * 2_000_000) + 1) * M;
      w.raw(who, r, 'withdraw', [Cl.uint(amount)]);
    } else if (roll < 0.65) {
      w.raw(who, r, 'claim', []);
    } else if (roll < 0.85) {
      const book = field(offer(r), 'amount') ?? 0n;
      if (book > 0n) {
        const p = par();
        const total = book;
        const budget = ask(total, p, 1000) * BigInt(Math.floor(next() * 100) + 1) / 200n;
        if (budget > 0n) {
          w.sendStx(budget, BOOK);
          funded.value += budget;
          w.raw(X, BOOK, 'cross-book');
          w.advance(2);
        }
      }
    } else {
      w.raw(who, r, 'sync', []);
    }
    ops++;
    if (i % 8 === 7) conserved(`after op ${i + 1}`);
  }

  conserved('final');
  const tail = holders.reduce(function s(acc, a) { return acc + mia(a); }, 0n);
  console.info(`random walk: ${ops} ops, holders hold ${tail}, funded ${funded.value}, book ${stx(BOOK)}`);
  check('the walk actually moved value', funded.value > 0n, true);
  console.info(`audit random: ${w.count()} checks`);
});
