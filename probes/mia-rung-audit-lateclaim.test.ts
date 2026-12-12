// Audit probe: a member who never came back claims from a closed round, after a new round opened.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M } from './world';

test('audit: late claim from a closed round while a new round is live', async function () {
  const w = await world();
  const { X, Y, Z, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const dep = 1_000_000n * M;
  call('X deposits', X, r, 'deposit', [Cl.uint(dep)]);
  call('Y deposits', Y, r, 'deposit', [Cl.uint(dep)]);
  const p = par();
  const total = field(offer(r), 'amount')!;
  const xs0 = stx(X), ys0 = stx(Y), zs0 = stx(Z), zm0 = mia(Z);
  w.fill('sell out epoch 0', ask(total, p, 1000));
  check('epoch 0 sold out', offer(r), 'none');

  // New round opens before X ever claims.
  call('Z opens epoch 1', Z, r, 'deposit', [Cl.uint(dep)]);
  const state = read(r, 'get-state');
  check('a new round is live', state.includes('(epoch u1)'), true);
  console.info(`after reopen: ${state}`);

  const xres = w.raw(X, r, 'claim', []);
  const yres = w.raw(Y, r, 'claim', []);
  console.info(`late claim X -> ${xres}`);
  console.info(`late claim Y -> ${yres}`);
  check('late claim X paid', xres, function v(x: string) { return x.startsWith('(ok'); });
  check('late claim Y paid', yres, function v(y: string) { return y.startsWith('(ok'); });

  const xpaid = stx(X) - xs0, ypaid = stx(Y) - ys0;
  console.info(`X paid=${xpaid} Y paid=${ypaid}`);
  check('X got its epoch-0 share', xpaid, function v(s: bigint) { return s > 0n; });
  check('Y got its epoch-0 share', ypaid, function v(s: bigint) { return s > 0n; });
  check('X and Y were paid the same', xpaid - ypaid, function v(d: bigint) { return d <= 2n && d >= -2n; });

  // The live epoch must be untouched by the late claims.
  check('Z position intact', read(r, 'get-position', [Cl.principal(Z)]), function v(x: string) {
    return x.includes('shares u1000000000000');
  });
  call('Z withdraws from the live round', Z, r, 'withdraw', [Cl.uint(10000000n * M)]);
  check('Z balance restored after withdraw', mia(Z) - zm0, function v(m: bigint) { return m <= 2n * M && m >= -2n * M; });
  console.info(`audit late claim: ${w.count()} checks`);
});
