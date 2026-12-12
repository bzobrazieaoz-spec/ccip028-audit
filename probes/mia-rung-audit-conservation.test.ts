// Audit probe: conservation across a partial fill and two full withdrawals.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M, ONE } from './world';

test('audit: MIA and STX are conserved across a partial fill with two members', async function () {
  const w = await world();
  const { X, Y, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  call('X deposits 1M', X, r, 'deposit', [Cl.uint(ONE)]);
  call('Y deposits 1M', Y, r, 'deposit', [Cl.uint(ONE)]);

  const p = par();
  const total = field(offer(r), 'amount')!;
  check('book holds both deposits', total, 2n * ONE);

  const f = ask(total, p, 1000) / 2n;
  const xm0 = mia(X), ym0 = mia(Y), xs0 = stx(X), ys0 = stx(Y);
  w.fill('half the book fills', f);

  const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
  const acquired = total - (field(offer(r), 'amount') ?? 0n);
  console.info(`burned=${burned} acquired=${acquired} left-on-book=${field(offer(r), 'amount')}`);

  call('X withdraws all', X, r, 'withdraw', [Cl.uint(10000000n * M)], function v(x: string) {
    return x.startsWith('(ok') || x === '(err u7006)';
  });
  call('Y withdraws all', Y, r, 'withdraw', [Cl.uint(10000000n * M)], function v(x: string) {
    return x.startsWith('(ok') || x === '(err u7006)';
  });

  const stxOut = (stx(X) - xs0) + (stx(Y) - ys0);
  const miaOut = (mia(X) - xm0) + (mia(Y) - ym0);
  const rungLeft = mia(r);
  console.info(`stxOut=${stxOut} miaOut=${miaOut} rungLeft=${rungLeft}`);

  check('every uSTX that entered was paid out', stxOut, function v(s: bigint) { return s <= f && s >= f - 2000n; });
  check('MIA out + burned + rung residue = deposits', miaOut + burned + rungLeft, function v(s: bigint) {
    return s <= 2n * ONE && s >= 2n * ONE - 2n * M;
  });
  check('nothing burned twice', burned <= acquired + 2n, true);
  console.info(`audit conservation: ${w.count()} checks`);
});
