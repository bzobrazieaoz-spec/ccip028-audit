// Audit probe: who owns a position opened through mia-rung-dispatch?
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, alloc, field, M, ONE } from './world';

test('audit: dispatch deposit ownership', async function () {
  const w = await world();
  const { X, Z, R, DISPATCH, check, call, read, mia } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  // Fund the dispatch contract the way a user would have to: its balance is the only source.
  call('X moves 1M MIA to the dispatch', X, 'mock-mia', 'transfer', [
    Cl.uint(ONE),
    Cl.principal(X),
    Cl.principal(DISPATCH),
    Cl.none(),
  ], function v(x: string) { return x.startsWith('(ok'); });
  console.info(`dispatch MIA=${mia(DISPATCH)} X MIA=${mia(X)}`);

  const res = w.raw(X, DISPATCH, 'deposit', [Cl.uint(ONE), alloc([[r, ONE]])]);
  console.info(`dispatch.deposit -> ${res}`);

  const posX = read(r, 'get-position', [Cl.principal(X)]);
  const posD = read(r, 'get-position', [Cl.principal(DISPATCH)]);
  console.info(`position(X)=${posX}`);
  console.info(`position(dispatch)=${posD}`);

  // In Clarity tx-sender stays the original sender, so the rung records the caller.
  check('the caller owns the position', posX.includes('shares u1000000000000'), true);
  check('the dispatch contract owns nothing', posD.includes('shares u0'), true);
  console.info(`audit dispatch: ${w.count()} checks`);
});
