// Audit probe: stack several dust refunds and check nothing leaks or gets stuck.
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M } from './world';

test('audit: repeated dust refunds neither leak nor brick the rung', async function () {
  const w = await world();
  const { X, Y, Z, EXTRA, R, BOOK, check, call, read, mia, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const dep = 1_000_000n * M;
  const holders = [X, Y, Z, EXTRA[0], EXTRA[1]];
  let burned0 = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;

  for (let round = 1; round <= 5; round++) {
    call(`round ${round}: X deposits`, X, r, 'deposit', [Cl.uint(dep)]);
    const total = field(offer(r), 'amount')!;
    const p = par();
    const keep = 5000n * M;
    const f = ask(total, p, 1000) - ask(keep, p, 1000);
    w.fill(`round ${round}: fill leaving dust`, f);
    call(`round ${round}: sync`, Z, r, 'sync');
    const state = read(r, 'get-state');
    console.info(`round ${round}: ${state}`);
  }

  const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
  const supply = BigInt(String(read('mock-mia', 'get-total-supply')).match(/u(\d+)/)![1]!);
  const held = holders.reduce(function s(acc, a) { return acc + mia(a); }, 0n) + mia(w.D);
  const total = held + mia(r) + mia(BOOK);
  console.info(`burned=${burned} rung=${mia(r)} book=${mia(BOOK)} supplied=${supply} counted=${total}`);
  check('MIA conserved across five dust rounds', total, supply);
  check('each round burned most of the deposit', burned - burned0, function v(b: bigint) {
    return b >= 5n * (dep - 5000n * M) - 5n * M;
  });
  call('X withdraws the accumulated dust', X, r, 'withdraw', [Cl.uint(10000000n * M)], function v(x: string) {
    return x.startsWith('(ok') || x === '(err u7006)';
  });
  check('rung keeps at most dust', mia(r), function v(m: bigint) { return m <= 10n * M; });
  console.info(`audit dust loop: ${w.count()} checks`);
});
