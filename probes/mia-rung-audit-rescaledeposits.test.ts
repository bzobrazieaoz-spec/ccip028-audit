// Audit probe: several rescales with a fresh deposit between them (bounty item 3).
import { test } from 'vitest';
import { Cl } from '@stacks/transactions';
import { world, ask, field, M, ONE } from './world';

test('audit: deposits between rescales are neither diluted nor over-credited', async function () {
  const w = await world();
  const { X, Y, Z, EXTRA, R, BOOK, check, call, read, mia, stx, offer, par } = w;
  w.initAll();
  w.executeVia(w.PROPOSAL);
  w.advance(1008);

  const r = R[1000];
  const members = [X, Y, Z, EXTRA[0], EXTRA[1]];
  const deposits: bigint[] = [];
  const fills: bigint[] = [];
  const stxBefore = members.map(function b(a) { return stx(a); });
  const miaBefore = members.map(function b(a) { return mia(a); });

  for (let i = 0; i < 5; i++) {
    call(`member ${i} deposits 1M`, members[i]!, r, 'deposit', [Cl.uint(ONE)]);
    deposits.push(ONE);
    if (i === 4) break;
    const total = field(offer(r), 'amount')!;
    const p = par();
    const keep = total / 2000n;
    const f = ask(total, p, 1000) - ask(keep, p, 1000);
    fills.push(f);
    w.fill(`fill ${i + 1} leaves ~0.05%`, f);
    call(`sync ${i + 1}`, members[i]!, r, 'sync');
    const state = read(r, 'get-state');
    check(`rescale happened ${i + 1}`, state.includes(`(scale u${i + 1})`), true);
  }

  const burned = field(read(BOOK, 'get-info'), 'total-burned-mia') ?? 0n;
  for (let i = 0; i < 5; i++) {
    call(`member ${i} claims`, members[i]!, r, 'claim', []);
    call(`member ${i} withdraws`, members[i]!, r, 'withdraw', [Cl.uint(10000000n * M)], function v(x: string) {
      return x.startsWith('(ok') || x === '(err u7006)';
    });
  }

  const stxOut = members.reduce(function s(acc, a, i) { return acc + (stx(a) - stxBefore[i]!); }, 0n);
  const miaOut = members.reduce(function s(acc, a, i) { return acc + (mia(a) - miaBefore[i]!); }, 0n);
  const deposited = deposits.reduce(function s(a, b) { return a + b; }, 0n);
  const filled = fills.reduce(function s(a, b) { return a + b; }, 0n);
  console.info(`deposited=${deposited} filled=${filled} stxOut=${stxOut} miaOut=${miaOut} burned=${burned} rung=${mia(r)}`);

  check('all filled STX reached the members', stxOut, function v(s: bigint) { return s <= filled && s >= filled - 5000n; });
  check('balances + burned + rung cancel out', miaOut + burned + mia(r), function v(t: bigint) { return t <= 10n * M && t >= -10n * M; });
  check('only dust is left behind between them', mia(r), function v(m: bigint) { return m <= 10n * M; });
  console.info(`audit rescale deposits: ${w.count()} checks`);
});
