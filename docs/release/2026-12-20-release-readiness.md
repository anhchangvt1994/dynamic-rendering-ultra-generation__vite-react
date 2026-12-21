# Big-update release readiness

## Decision

**HOLD production rollout.** Preparation review only; no production connections, migration, backup, or deploy performed. Candidate branch jupiter/241026_big-update, HEAD 3c76770 at review. Physical-phone acceptance waived by owner; no physical PASS claimed.

## Scope to release

Held-item equip/transfer/rewards, qualitative team and move advice, client-reported rankings and owned-roster copy, session opening fix (policy2). No released probability predictor; no simulation-filtered item advisor. Research commands must not be part of startup or deployment.

## Fresh checks

- Expanded regression including scripts/deploy: **2163 total, 2154 pass, 9 fail, 0 skip**. Previously green 2125 application/battle tests alone do not establish deployment readiness.
- TypeScript noEmit PASS; Vite frontend build PASS. This does not prove the server/PM2 artifact works.
- Isolated held SQL behavior/replay/distribution/concurrent copy conservation PASS.
- Isolated ranking lifecycle/ACL/cross-account visibility/held rollback and reapply PASS.
- Local migration ledger: all 59 repository versions applied, none pending. This says nothing about production ledger/checksums.
- General migration command applies **all pending migrations AND all three seed files**, not only these features. Seeds: pokemon_build_v1.sql, pokemon_evolution_v1.sql, pokemon_shards_v1.sql. Review reference-data changes before any production use.

## Update 2026-12-21: deployment-suite blockers repaired (tests only)

After owner approval the nine failures were analysed; **no production deployment code changed** (a temporary mutation of the PM2 settle logic was reverted). Result: deploy suite **39/39**, full regression **2164/2164**, TypeScript and Vite build PASS.

- PM2 settle: the test assumed 2 ms polls fit inside a 10 ms window; Windows timers wake every ~15 ms, so the old PID passed the window before the replacement appeared. The test now measures that a replaced PID restarts the whole 80 ms window. Mutation check (`stableSince ??=`) failed it; real code restored.
- Art folder: `server/.env.production` is tracked and reloaded with override, so deleting the process variable never exercised the default. Split into a development-mode default test (checkout folder) and a production test that expects the tracked explicit value. This confirms the C:\root\pokemon-art value is the tracked production setting, not a test bug in PathHandler. Whether that path is correct for the real server must still be confirmed by the operator.
- uWS readiness (2 tests): forked server inherited node:test runner flags that are invalid for Worker (`ERR_WORKER_INVALID_EXEC_ARGV`); fork now uses empty execArgv like PM2. Windows junction replaces the privileged symlink to shared dependencies; cleanup removes only the link first. A first failed cleanup left six temp fixture directories, removed safely; project node_modules intact (725 entries).
- Dependency-restore tests: junction used for the linked-directory rejection test (passes). Restoring a **relative symlink** needs a real symlink; without privilege the test now runs without that link and **relative-link preservation remains unverified on Windows**.

**Still required before production:** run the deployment suite and PM2/uWS smoke on a Linux target-like host (symlink preservation, real process replacement, art storage permissions); confirm the production art path; staging migration, backup restore and rollback rehearsal; written approval for the deployment window.

## Deployment blockers found (original findings, before the repairs above)

1. PM2 health verification waits for same new online PID to settle: fails `reads >= 5` even when run alone. Uses real 2ms polls/10ms stable window; investigate scheduling assumption versus actual health semantics. Do not weaken production health verification to satisfy test.
2. Four dependency-recovery tests (install/build/reload/state failures): fixture symlink EPERM on Windows.
3. Linked dependency rejection test: symlink EPERM on Windows.
4. Two real uWS readiness tests (browser on/off): fixture node_modules symlink EPERM on Windows. Must run on target-like Linux or implement equivalent Windows fixture support without skipping actual readiness assertion.
5. Server default art folder test: actual C:\root\pokemon-art versus checkout\pokemon-art. PathHandler intentionally honors ServerConfig.rootCache on server before checkout fallback; determine whether configured rootCache is deliberate for target environment. Test forces ENV=production but inherits other configuration. Do not change production cache semantics without verifying config provenance.

Total: 1 timing + 5 symlink + 2 uWS symlink + 1 art config = 9 failures. Existing deployment tooling was not modified during this preparation review.

## Migration identity and order

1. 20261213000000_held_items.sql — SHA256 e63fbf2be6e705a9afc88586a6725d40c25a488f697b0f576c74bab915302ab6
2. 20261213000100_held_item_confirmed_donor.sql — SHA256 f9092441a6cb030c8a806ab7b2511e2ab711a5573b033727a0f23848425af50c
3. 20261216000000_battle_rankings.sql — SHA256 e142d133a19d34f1f2dee9f71b4875e8911b5d74e379c32397f783e528616564

DB before frontend. Held frontend requires held schema; ranking RPC absence degrades to retry but is not acceptance. Do not reapply CREATE TABLE over applied versions. Inspect exact remote pending list first, without printing credentials.

## Staging/recovery checklist (not yet executed)

- Identify approved staging and production targets, release revision and known-compatible previous artifact.
- Resolve deploy-suite blockers; run Linux-target PM2/uWS smoke with browser on/off, process replacement and static/art routes. Verify explicit artwork storage and service account permissions.
- Verify client bundle has only publishable key, correct API origin and no localhost/debug secrets; verify service-role keys never included. Current review did not inspect production secret files.
- Access-controlled full backup including schema/data/grants/migration ledger; record encrypted location outside git and restore into an isolated environment. A schema-only test DB is NOT backup recovery.
- Record reference seed checksums and intended changes. Preserve pre-migration inventory totals privately.
- Drain finish/equip writes, apply only reviewed pending migrations by established process, reload schema cache, then release frontend/server. Explicit deployment approval still required.
- Smoke: login, team load, stock equip/reload/unequip conservation, stale donor rejection, ordinary battle completion/replay, insights, Gym claim snapshot, separate-account ranking/copy/save/reload. No fabricated production wins or grants.
- Observe RPC/claim/finish failures and PM2 replacement health; abort rollout on failures.
- Prefer frontend rollback plus additive DB retained. Held down SQL deletes all stock/worn items and restores older battle_finish; requires explicit destructive approval and dependency inspection. It does not repair migration ledger or restore inventory.

## Remaining decision boundary

Prepared runbook and local evidence are complete for this review; release readiness is NOT approved while deploy tests fail, staging/backup restore are unexecuted, and production configuration is unverified. No automatic commit/push requested for preparation changes.
