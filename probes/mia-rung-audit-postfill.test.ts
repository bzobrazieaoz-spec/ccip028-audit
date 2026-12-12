// Audit probe: a deposit made after a partial fill gets the right share and MIA back.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M, ONE } from './world';

test('audit: deposit after a partial fill is neither diluted nor over-credited', async function () {
  const w = await world();
  const { X, Y, Z, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  call('X deposits 1M', X, r, 'deposit', [Cl.uint(ONE)]);
  const p = par();
  const total = field(offer(r), 'amount')!;
  const f = ask(total, p, 1000) / 2n;
  w.fill('half fills', f);
  call('Z syncs after the fill', Z, r, 'sync');
  const idx = field(read(r, 'get-state'), 'unfilled-index')!;
  check('index halved', idx, function v(i: bigint) { return i <= 500000000001n && i >= 499999999999n; });

  const xm0 = mia(X), ym0 = mia(Y);
  call('Y deposits 1M into the half-filled round', Y, r, 'deposit', [Cl.uint(ONE)]);
  const posY = read(r, 'get-position', [Cl.principal(Y)]);
  check('Y got twice the shares of a full round', posY.includes('shares u2000000000000'), true);

  call('X withdraws', X, r, 'withdraw', [Cl.uint(10000000n * M)]);
  call('Y withdraws', Y, r, 'withdraw', [Cl.uint(10000000n * M)]);
  const xback = mia(X) - xm0, yback = mia(Y) - ym0;
  console.info(`X back=${xback} Y back=${yback} rung left=${mia(r)}`);

  check('X recovers the unsold half', xback, function v(m: bigint) { return m <= ONE / 2n + M && m >= ONE / 2n - M; });
  check('Y balance restored (deposit fully recovered)', yback, function v(m: bigint) { return m <= 2n * M && m >= -2n * M; });
  check('nothing stuck in the rung', mia(r), function v(m: bigint) { return m <= 2n * M; });

  const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
  check('burned = the filled half', burned, function v(b: bigint) { return b <= ONE / 2n + M && b >= ONE / 2n - M; });
  console.info(`audit post-fill deposit: ${w.count()} checks`);
});
