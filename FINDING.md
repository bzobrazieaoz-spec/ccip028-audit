# CCIP-028 audit — finding: the shipped fuzz suite cannot pass on its default seed

**Severity:** low (QA / review tooling), not a fund-loss bug.
**Scope note:** the defect is in `tests/fuzz/book/`, not in the contracts. The contracts
themselves are consistent here: after the fix below, 300 fuzz runs pass.

## What happens

`npm run fuzz:book` runs `tests/fuzz/run.sh book invariant` with the default seed
**20261105**. On that seed the run fails:

```
₿     2588 Ӿ     2905   wallet_7 [FAIL] ccd015-redemption-book-mia-stx invariant-stx-conserved  false
Property failed after 41 tests.
Seed : 20261105
Counterexample path : 40:3:0:1:0:0:0:0
```

The action trace that reaches the failure ends with `dao-recall-stx` succeeding once.

## Cause

`invariant-stx-conserved` in `tests/fuzz/book/invariants.clar` is written for an older
revision of the recall path:

```clojure
;; dao-recall-stx moves the whole book balance to the mining treasury
(is-eq (+ (stx-get-balance current-contract) (stx-get-balance MINING_TREASURY))
       (- (var-get rv-funded) (var-get total-spent-ustx)))
```

The contract sends the recalled balance to the **rewards** treasury, not the mining one:

```clojure
;; contracts/extensions/ccd015-redemption-book-mia-stx.clar:170
(define-public (dao-recall-stx)
  ...
  (try! (as-contract? ((with-stx balance))
    (try! (stx-transfer? balance current-contract REWARDS_TREASURY))))
```

`tests/fuzz/book/build.py` rebinds only `ccd002-treasury-mia-mining-v3` to its sink
(`MINING_TREASURY_SINK`) and leaves `REWARDS_TREASURY` pointing at the mainnet principal,
so the STX that `dao-recall-stx` moves is not counted by the invariant and the sum no
longer matches. The build script's own docstring repeats the stale claim ("the STX that
dao-recall-stx sends there is exactly its balance").

## Fix

Count the rewards treasury too:

```clojure
(is-eq (+ (stx-get-balance current-contract)
          (stx-get-balance MINING_TREASURY)
          (stx-get-balance REWARDS_TREASURY))
       (- (var-get rv-funded) (var-get total-spent-ustx)))
```

and update the comment in `tests/fuzz/book/build.py`.

## Proof that the contracts are fine on this path

After the one-line change, the same seed and run count pass:

```
$ python tests/fuzz/book/build.py
$ node <rendezvous>/dist/app.js tests/.build/fuzz-book ccd015-redemption-book-mia-stx \
      invariant --runs=300 --seed=20261105
OK, invariants passed after 300 runs.
```

## Reproduction

- repo: `citycoins/ccip028`, PR #11, head `3d5dd24874`
- `python tests/fuzz/book/build.py`
- `node <rendezvous>/dist/app.js tests/.build/fuzz-book ccd015-redemption-book-mia-stx invariant --runs=300 --seed=20261105`
- before the fix: `Property failed after 41 tests`, `invariant-stx-conserved` false
- after the fix: `OK, invariants passed after 300 runs`

## Also verified clean (own probes, `tests/rungs/`)

Six adversarial Clarinet tests were written and pass against the rung contracts: dust
refund on a partial fill below the rung minimum, `mia-rung-dispatch` ownership, MIA/STX
conservation over a partial fill, full sell-out with closed-round claims, a late claim
after a new round opened, and a deposit after a partial fill. The full rung suite is
16 files / 22 tests green.


## History: why the invariant went stale (branch `3d5dd24874`)

| Date (UTC) | Commit | What changed |
|---|---|---|
| 2026-12-07 22:27 | `16377d7f` | `tests/fuzz/book/build.py` written (rebinds the mining treasury only) |
| 2026-12-11 04:24 | `8ec2893f` | last edit to `tests/fuzz/book/invariants.clar` — still "the mining treasury" wording |
| **2026-12-12 16:18** | **`3d5dd248`** | **`fix(ccd015): recall STX to the rewards treasury`** — the contract's recall target moved |

The recall target moved one day after the last edit of the invariant, and neither the invariant nor
`build.py` was updated in that commit, so the repository's default fuzz command has been red since.
