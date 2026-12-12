# CCIP-028 audit — second finding: the vault property suite imports an undeclared dependency

**Severity:** low (packaging / test tooling; the vault unit property tests cannot run on a clean install).
**Reproduction:** standard `pnpm install` (strict node_modules layout) on head `3d5dd24874`.

## What happens

```
$ pnpm install
$ pnpm exec vitest run tests/vault/unit/properties.test.ts
FAIL  |vault-unit| tests/vault/unit/properties.test.ts
Error: Cannot find package 'fast-check' imported from
  D:/.../tests/vault/unit/properties.test.ts
 ❯ tests/vault/unit/properties.test.ts:2:1
  1| import {it,expect} from 'vitest';
  2| import fc from 'fast-check';
```

`package.json` lists `@stacks/transactions`, `stxer`, `vitest`, `@stacks/clarinet-sdk` and
`@stacks/rendezvous`, but **not `fast-check`**, although `tests/vault/unit/properties.test.ts`
imports it directly. The suite passes for the authors only because npm hoists `fast-check`
(it arrives as a transitive dependency of `@stacks/rendezvous`); with pnpm's isolated layout the
import fails and the whole `vault-unit` project is reported as a failed test file — 102 other
tests pass, this one cannot even load.

## Fix

Add the direct dependency:

```json
"devDependencies": {
  "fast-check": "^4.10.3"
}
```

(then `pnpm install` and the property suite loads).

## Context

This was found while running the full suite for the bounty audit:

```
$ pnpm exec vitest run
Test Files  1 failed | 26 passed (27)
     Tests  102 passed (102)
```

The other known red target is the book fuzzer (`FINDING.md`): its STX-conservation invariant still
assumes `dao-recall-stx` pays the mining treasury.

## Honest limits

- Test tooling only: no contract behaviour changes, no funds at risk.
- A reviewer running `npm install` (npm, not pnpm) will not see this, because npm flattens
  node_modules; the defect only shows on a strict install or in CI that uses pnpm.
