// Audit probe: claims interleaved with rescales (partial claim, then more rescales).
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M, ONE } from './world';

test('audit: a claim between rescales is paid once and never double counted', async function () {
  const w = await world();
  const { X, Y, Z, EXTRA, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const members = [X, Y, Z, EXTRA[0], EXTRA[1]];
  const stx0 = members.map(function b(a) { return stx(a); });
  const fills: bigint[] = [];

  call('X deposits 1M', X, r, 'deposit', [Cl.uint(ONE)]);
  for (let i = 0; i < 4; i++) {
    if (i > 0) {
      // a fresh deposit re-pushes what the previous dust refund left behind
      call(`member ${i} deposits 1M`, members[i]!, r, 'deposit', [Cl.uint(ONE)]);
    }
    const total = field(offer(r), 'amount');
    if (total === null) {
      console.info(`round ${i}: nothing on the book, stopping`);
      break;
    }
    const p = par();
    const keep = total / 2000n;
    const f = ask(total, p, 1000) - ask(keep, p, 1000);
    fills.push(f);
    w.fill(`fill ${i + 1} leaves ~0.05%`, f);
    call(`sync ${i + 1}`, X, r, 'sync');
    const state = read(r, 'get-state');
    check(`rescale ${i + 1}`, state.includes(`(scale u${i + 1})`), true);
    if (i < 3) {
      const res = w.raw(X, r, 'claim', []);
      console.info(`claim after rescale ${i + 1}: ${res}`);
      check(`claim after rescale ${i + 1} succeeded`, res, function v(x: string) { return x.startsWith('(ok'); });
    }
  }

  const held = members.reduce(function s(acc, a) { return acc + mia(a); }, 0n) + mia(w.D);
  const supply = BigInt(String(read('mock-mia', 'get-total-supply')).match(/u(\d+)/)![1]!);
  const totalStx = members.reduce(function s(acc, a, i) { return acc + (stx(a) - stx0[i]!); }, 0n);
  const filled = fills.reduce(function s(a, b) { return a + b; }, 0n);
  console.info(`fills=${fills.length} filled=${filled} stxOut=${totalStx} rung=${mia(r)} booked=${mia(BOOK)} supply=${supply}`);
  check('nobody was paid more than the fills', totalStx, function v(s: bigint) { return s <= filled; });
  check('MIA conserved after interleaved claims', held + mia(r) + mia(BOOK), function v(t: bigint) { return t === supply; });
  console.info(`audit claim-rescale: ${w.count()} checks`);
});
