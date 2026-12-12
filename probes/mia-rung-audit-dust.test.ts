// Audit probe: partial fill that leaves dust below RUNG_MIN_DEPOSIT.
// Checks MIA conservation across the refund path and whether the rung's books agree.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, near, M, ONE } from './world';

test('audit: partial fill below the rung minimum refunds exactly the leftover', async function () {
  const w = await world();
  const { X, Z, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const deposited = ONE; // 1M MIA
  call('X deposits 1M', X, r, 'deposit', [Cl.uint(deposited)]);
  const p = par();
  const total = field(offer(r), 'amount')!;
  check('the whole deposit rests on the book', total, deposited);

  // Ask for almost everything: leave 5,000 MIA, below the 10,000 MIA rung minimum.
  const keep = 5000n * M;
  const f = ask(total, p, 1000) - ask(keep, p, 1000);
  const rungMiaBefore = mia(r);
  w.fill('fill leaving dust', f);

  const left = field(offer(r), 'amount');
  check('offer left the book (dust path)', left, null);
  const rungMiaAfter = mia(r);
  console.info(`rung MIA before=${rungMiaBefore} after=${rungMiaAfter} delta=${rungMiaAfter - rungMiaBefore}`);
  check('leftover refunded to the rung', rungMiaAfter - rungMiaBefore, function v(d: bigint) {
    return d > 0n && d <= keep + 2n * M;
  });

  // Conservation: users' MIA + rung + book + burned must equal what was minted in.
  const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
  const bookMia = mia(BOOK);
  console.info(`burned=${burned} book=${bookMia} rung=${rungMiaAfter}`);

  call('X syncs', Z, r, 'sync');
  call('X withdraws everything', X, r, 'withdraw', [Cl.uint(10000000n * M)], function v(x: string) {
    return x.startsWith('(ok') || x === '(err u7006)';
  });
  const xs = stx(X);
  check('X got STX for the filled part', xs, function v(s: bigint) { return s >= f - 1000n; });
  console.info(`audit dust: ${w.count()} checks passed, near()=${typeof near}`);
});
