# Big-update verification — 2026-12-20

Branch: `jupiter/241026_big-update`. Native verification, no subagents.

## Fresh acceptance evidence

- Actual signed-in local app: item picker opens/closes, Escape preserves parent manager, focus returns, persisted combatant items match local database. Desktop and 320px checks PASS; one member/one stock kind.
- Actual qualitative insights: 36 type cells, disclaimer, touch targets and panel bounds PASS desktop/320px. Move advice appeared after loading; no percentage represented as a prediction.
- Actual ranking panel: RPC loaded without error, privacy/disclaimer/layout PASS desktop/320px. Zero entries, so actual record preview/copy was NOT exercised in this run.
- Browser console: 0 errors.
- Final full suite: 2115/2115 PASS, 0 failed/skipped; TypeScript noEmit exit 0; Vite build exit 0. Node localStorage experimental warnings remain. Graph updated (SQL parser dependency warning remains); diff check clean.
- Isolated SQL regression: snapshot lifecycle, deduplication, ACLs, held rollback and reapply PASS. Synthetic server fixtures, NOT engine-earned wins. Source/production database untouched. Retained isolated databases include failed attempts; no cleanup claimed.
- SQL harness regression found and fixed: rankings-db-check unconditionally reapplied CREATE TABLE after copying an already migrated schema. Observed RED `relation battle_rank_snapshots already exists`; conditionally apply missing migration and restore its explicit ACLs in the existing-schema branch; GREEN all three SQL acceptance groups. Attempt to preserve all dump ACLs failed on extension permissions and was reverted; only migration-owned ACLs restored.
- Player learnset fixture and shared projection: full behavioral tests and session integration cover catalogue filtering, metadata, immutable attachment, malformed seed, missing species and emergency replacement execution. Legacy generators/canonical unchanged.

## Honest release status

- Item equip, qualitative team/move advice, rankings and safe roster-copy code exist with automated coverage. Fresh browser run here does NOT prove a naturally earned held-drop chain or populated ranking-copy UI.
- Win probability remains NOT released: schema-2/schema-3 calibration failed the registered gate. No invented percentages, gate relaxation or new research campaign.
- Known first-turn opening/bad_command behavior is not fixed by the learnset change; worker fallback parity and initial generated-roster move legality are not proven by it.
- Physical phone/native zoom and production deployment not verified. Production migrations/deployment not performed.
- No finite test run establishes absence of all bugs. This record separates observed PASS from pending acceptance.
