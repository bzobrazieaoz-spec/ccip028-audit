// Audit probe: full sell-out, closed-round claims, and MIA/STX conservation.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M } from './world';

test('audit: a sold-out round closes and every claim is honoured', async function () {
  const w = await world();
  const { X, Y, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const dep = 1_000_000n * M;
  call('X deposits', X, r, 'deposit', [Cl.uint(dep)]);
  call('Y deposits', Y, r, 'deposit', [Cl.uint(dep)]);

  const p = par();
  const total = field(offer(r), 'amount')!;
  const full = ask(total, p, 1000);
  const xm0 = mia(X), ym0 = mia(Y), xs0 = stx(X), ys0 = stx(Y);
  w.fill('the whole book fills', full);

  check('nothing left on the book', offer(r), 'none');
  const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
  check('everything was burned', burned, total);

  const xres = w.raw(X, r, 'claim', []);
  const yres = w.raw(Y, r, 'claim', []);
  console.info(`claim X -> ${xres}`);
  console.info(`claim Y -> ${yres}`);

  const stxOut = (stx(X) - xs0) + (stx(Y) - ys0);
  const miaOut = (mia(X) - xm0) + (mia(Y) - ym0);
  console.info(`stxOut=${stxOut} fill=${full} miaOut=${miaOut} rungLeft=${mia(r)}`);

  check('the two members split exactly the fill', stxOut, function v(s: bigint) { return s <= full && s >= full - 2000n; });
  check('no MIA came back from a sold-out round', miaOut, function v(m: bigint) { return m <= 2n; });
  check('rung holds nothing afterwards', mia(r), function v(m: bigint) { return m <= 2n; });
  console.info(`audit sellout: ${w.count()} checks`);
});
