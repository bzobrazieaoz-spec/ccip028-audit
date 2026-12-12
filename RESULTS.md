# CCIP-028 audit — second artifact: adversarial probes that pass

The finding filed for this bounty is in `FINDING.md` (the shipped fuzz invariant is stale).
This file records the contract-level probes written while looking for a defect in the
money path, so a reviewer can see what was checked and what stayed clean.

All probes live in `tests/rungs/` of a checkout of `citycoins/ccip028` at `3d5dd24874`
and run with `vitest run --project rungs`.

## Probes

| File | Scenario | Result |
|---|---|---|
| `mia-rung-audit-dust.test.ts` | partial fill leaving less than `RUNG_MIN_DEPOSIT` on the book | leftover refunded exactly (5,000 MIA), MIA/STX conserve |
| `mia-rung-audit-dispatch.test.ts` | deposit routed through `mia-rung-dispatch` | the position belongs to the caller (`tx-sender` is the original sender), not the dispatcher |
| `mia-rung-audit-conservation.test.ts` | half fill, then two full withdrawals | every uSTX that entered left, MIA = withdrawn + burned |
| `mia-rung-audit-sellout.test.ts` | full sell-out, claims from the closed round | both members paid their exact share, nothing stuck in the rung |
| `mia-rung-audit-lateclaim.test.ts` | member never returns; round closes; a new round opens; claim afterwards | late claim paid exactly what the early claimers got, new round untouched |
| `mia-rung-audit-postfill.test.ts` | deposit made after a partial fill | correct double share count, full deposit recovered |
| `mia-rung-audit-random.test.ts` | 160 random deposit/withdraw/claim/fill/sync operations, seed 20261212 | MIA conserved at 20 checkpoints, book never paid more than it received |

Full rung suite with all probes: **16 files / 22 tests green** (35 s).

## What the probes did not find

No loss of funds, no dilution, no double spend of a member's share, no unstuck reserve.

## Notes for the authors

- `unfilled-index` is refreshed only in `sync`, and every entry point that changes shares
  calls `sync` first, so a depositor is never priced on a stale index. Worth a comment in
  the contract, because the ordering is load-bearing.
- `tests/fuzz/book/invariants.clar` still models `dao-recall-stx` as paying the mining
  treasury (see `FINDING.md`); the run fails on the repository's default seed.
