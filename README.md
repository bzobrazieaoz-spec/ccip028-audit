# CCIP-028 audit — findings and verification notes

Audited head: `citycoins/ccip028` PR #11 at `3d5dd24874`. Written for the AIBTC bounty
"Audit MIA rungs + ccd015 (CCIP-028) after fixes".

## Findings

### 1. The shipped fuzz suite cannot pass on its default seed — `FINDING.md`

`npm run fuzz:book` (seed 20261105) fails after 41 tests:
`invariant-stx-conserved` is `false`. The invariant still models `dao-recall-stx` as paying the
mining treasury, while the contract sends the recalled balance to `REWARDS_TREASURY`;
`tests/fuzz/book/build.py` rebinds only the mining treasury, so the STX that recall moves is not
counted. Adding the rewards balance makes the same seed pass 300 runs.

- upstream issue: https://github.com/citycoins/ccip028/issues/12
- fix: count `(stx-get-balance REWARDS_TREASURY)` in the invariant; update the stale comment in
  `build.py`

### 2. The vault property suite imports a dependency `package.json` does not declare — `FINDING2.md`

`tests/vault/unit/properties.test.ts` imports `fast-check`, which is only a transitive dependency
of `@stacks/rendezvous`. With a strict pnpm install the file fails to load
(`Cannot find package 'fast-check'`), and `vitest run` reports the whole `vault-unit` project as
failed — 102 other tests pass.

- upstream issue: https://github.com/citycoins/ccip028/issues/13
- fix: add `"fast-check": "^4.10.3"` to devDependencies

Both findings are test tooling, not contract logic. The bounty scope is the contracts, so the
poster may judge them out of scope; they are reported here because they are reproducible defects
in the PR that block the repository's own review commands.

## What was verified in the contracts (`RESULTS.md`, `probes/`)

Ten adversarial Clarinet probes, ~270 checks, all passing against the rung contracts:
dust refund, stacked dust rounds, dispatch ownership, conservation over partial fills, full
sell-out and closed-round claims, late claims after a new round opened, deposit after a partial
fill, four rescales with a deposit between each, and two randomised walks (160 and 200 operations
across one and two rungs, the dispatch and direct donations). Full suite: 27 files, 102 tests.

No loss of funds, no dilution of shares, no way to bypass the rung minimum or the book's par
ceiling, no permanently stuck reserve was found.

## Reproduce

```bash
# node + python3 (or set PYTHON_BIN) required
pnpm install
pnpm exec vitest run                                   # 26 pass, vault-unit needs finding 2 fixed
python tests/fuzz/book/build.py
node <rendezvous>/dist/app.js tests/.build/fuzz-book \
     ccd015-redemption-book-mia-stx invariant --runs=300 --seed=20261105   # finding 1
```
