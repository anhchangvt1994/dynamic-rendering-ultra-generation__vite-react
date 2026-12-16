# Held items — release and recovery checklist

Status: prepared and tested locally on 2026-12-15; **not deployed to production**. This is an operator runbook in the repository, not approval to migrate a remote database.

## Scope and compatibility

Apply, in order:

1. `supabase/migrations/20261213000000_held_items.sql`
2. `supabase/migrations/20261213000100_held_item_confirmed_donor.sql`

The second replaces the two-argument equip RPC with a three-argument RPC whose donor argument defaults to null. Old clients can continue omitting the donor; new clients bind a confirmed transfer to the named Pokémon. Deploy the database before the new frontend: the new frontend reads `pokemon_individuals.held_item` and `held_bag` and cannot run correctly against the old schema.

No release win-probability model or background calibration is included. Qualitative team analysis is not a prediction. Advisory move suggestions read reference learnsets while the panel is open; they do not apply moves automatically.

## Before deployment

- Obtain explicit production maintenance/deployment approval. Identify the intended database and application release without printing connection strings or credentials.
- Inspect the current migration ledger and every pending migration against the checked-out release. Check for later changes to `battle_finish`; the supplied down script restores the November 28 definition and must not overwrite later unrelated work.
- Take an access-controlled full database backup, including data, schema, grants and migration ledger, using the environment's established backup procedure. Record the backup location and verify restore in an isolated environment. Never commit the backup or credentials.
- Separately record the pre-deploy frontend revision, current migration versions, stock totals, worn-item totals (if already installed), and relevant reward totals. Restrict any per-user export as private data.
- Run `node scripts/pokemon-battle/held-db-check.mjs` locally. It requires the local Docker container `supabase_db_pokedex`, copies schema only into a new `held_verify_*` database and retains synthetic fixtures for inspection. It does not validate a production backup.
- Announce a maintenance window and stop battle completion/equip writes during schema changes. Do not rely on merely hiding the item picker: already-open tabs can still issue requests.

## Apply

The repository entry point is `yarn migrate` for the self-hosted production configuration, or `yarn migrate --local` for the local development stack. **These commands apply all pending migrations and configured seed files, not just the two held-item files.** Review that entire set before using the entry point; do not run it against production simply to test this feature.

Use the approved deployment process to apply the reviewed migrations, confirm both versions are recorded successfully, and then release the compatible frontend. Preserve migration error output without secrets. On an error, stop and inspect the transaction/schema/ledger state before retrying; do not mark failed migrations as applied to bypass an error.

## Post-deploy acceptance

Use a designated test account; do not grant arbitrary stock to real players for a smoke test.

- Catalogue has 29 entries; stock has own-user SELECT RLS and no direct authenticated writes.
- Authenticated users can call `pokemon_hold_item(uuid,text,uuid)`; anonymous callers cannot. Internal `battle_give_held` and `battle_held_rules` must not be callable by authenticated/anonymous clients.
- Equip from existing stock, reload, verify team/combatant item, unequip, and verify total stock plus worn copies is conserved.
- Transfer confirmation names the actual donor. A stale donor must fail rather than take another Pokémon's item.
- Different accounts cannot read one another's stock or equip one another's Pokémon.
- For an ordinary completed battle, check result/reward persistence and ticket replay. Replaying the same ticket must not grant another item. A win need not drop an item; do not manufacture a production win or keep playing only to force a random drop.
- Check the item picker and team-insights panel on narrow screens, keyboard Escape/focus return and an actual phone. Physical-phone and native-browser-zoom acceptance have not yet been completed locally.
- Watch for schema-cache/RPC signature errors, failed item reads, duplicate grants, wrong-donor changes and battle completion failures. Halt rollout if any occur.

The automated SQL suite uses synthetic tickets and proves win → held grant → idempotent replay. A naturally rolled held drop shown end-to-end in the full app remains unobserved; do not report it as verified.

## Preferred recovery: preserve data

If the new frontend fails but the schema/RPCs are healthy, revert the frontend to the known compatible release and leave the additive held schema/data in place while investigating. Existing clients can omit the default donor argument. Verify the actual rollback client before reopening service. Prefer a reviewed forward-fix migration over deleting players' inventory.

## Destructive schema rollback — emergency only

File: `supabase/rollbacks/20261213_held_items_down.sql`. It is intentionally outside the automatic migrations directory. Do not execute it against the source local database or production as a routine test.

**This deletes every held-bag row and every worn held item. Reapplying the migrations restores the catalogue and functions, not player inventory.** Stored `battle_rewards.rewards.held` values remain historical; ticket replay does not reconstruct the deleted stock.

Only after explicit destructive-operation approval:

1. Keep maintenance active and drain writes. Roll back/disable the new frontend first, including already-open sessions where possible.
2. Verify the backup and recovery point, and inspect the current `battle_finish` definition/dependencies against the down script. Stop if later migrations added unrelated behavior. Never add `CASCADE` to force the script through dependencies.
3. Execute the reviewed down script through an authenticated operator database session with stop-on-error enabled. The script wraps its changes in one transaction. Inspect failure state rather than assuming partial success or blindly retrying.
4. Verify the held tables/column/functions are absent, Pokémon records remain, and `battle_finish` matches the intended previous definition. Smoke-test the old application's battle completion before reopening.
5. Reconcile migration history using the deployment tool's supported, reviewed repair procedure. **The down SQL does not change `supabase_migrations.schema_migrations`.** A normal migration-up command may otherwise skip the two versions after rollback. Do not delete ledger rows blindly or rerun files over a partially migrated schema.
6. To return to the held-item release, choose an approved forward repair or reapplication sequence consistent with the ledger. Restore player stock/worn data from the protected backup under maintenance, checking foreign keys and copy totals. If battles/equips occurred after that backup, a full restore would discard those writes; reconciliation requires a separate recovery plan. Do not replay historical reward tickets as an inventory restore.

## Ranking migration compatibility (2026-12-16)

`20261216000000_battle_rankings.sql` is a separate additive migration. Its claim trigger reads an optional held item through row JSON so removing the held column does not block Gym/E4/Champion claims. `node scripts/pokemon-battle/rankings-db-check.mjs` verifies ranking snapshot/ACL/dedup behavior, held down SQL, a successful gym claim without held items, held reapplication, and both suites together on an isolated database.

The ranking frontend fails gracefully with a retry message until the new RPC is deployed. Existing terminal tickets are not backfilled. Results are client-reported and snapshots reflect server claim-time state, not a server replay or an atomic match to the client startup load. No identifying names/emails or individual IDs are published. Do not describe this as a verified competitive leaderboard. Capture triggers call `pokemon_build` during claims, so exercise normal Gym/E4/Champion startup in staging with reference seeds present before production release.

## Local rollback evidence

On 2026-12-15, schema-only fixture database `held_verify_1797352672672` passed:

- Held-item SQL behavior, ACL, reward replay/distribution tests and two concurrent authenticated equips conserving one copy.
- Pre-rollback inspection: one synthetic user, two Pokémon and one worn Life Orb.
- Down script: all held objects removed; both Pokémon retained; `battle_finish` body equals the exact pre-feature migration definition.
- Reapply both migrations: catalogue 29; current `battle_finish` restored; full SQL tests pass again.
- Stock and worn items are empty after reapply, confirming the destructive warning.

The source `postgres` database and its migration ledger were not changed by this roundtrip. Test database retained. This proves schema rollback/reapply on synthetic local data, **not production recovery, backup restoration or ledger repair**.
