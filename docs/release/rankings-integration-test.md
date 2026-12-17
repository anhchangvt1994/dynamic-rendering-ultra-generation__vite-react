# Battle rankings — local integration test script

Scope: LOCAL Docker Supabase and local dev server only. Never run against production. Results are client-reported; this script checks what the app and database leave behind, not that a victory was honest.

Tools: `scripts/pokemon-battle/rankings-local-audit.mjs` (read-only database audit), `scripts/pokemon-battle/rankings-browser-check.mjs` (read-only panel check), `scripts/pokemon-battle/rankings-db-check.mjs` (isolated SQL suite, already passing).

## 0. Preconditions

1. Local Postgres container `supabase_db_pokedex` is running and the dev server is up (`yarn dev`, port 5173). Free memory is above ~10 GB; the harness stops background servers under memory pressure.
2. Two local accounts: the documented fixture account `abc@gmail.com` and a second local-only account (sign-up on the local stack; its OTP is in the local mail UI on port 54324). Never reuse a real account.
3. `node scripts/pokemon-battle/rankings-db-check.mjs` passes (isolated database; leaves a retained `rank_verify_*` database).

## 1. Apply the migration to the local development database (needs explicit go-ahead)

This is the only step that changes the local development database.

1. Back up first: `docker exec supabase_db_pokedex pg_dump -U postgres -d postgres -Fc -f /tmp/pre_rankings.dump`, then `docker cp supabase_db_pokedex:/tmp/pre_rankings.dump <a folder outside the repository>`.
2. Apply `supabase/migrations/20261216000000_battle_rankings.sql` with `docker exec -i supabase_db_pokedex psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/migrations/20261216000000_battle_rankings.sql`.
3. Record the version in the local ledger so a later `yarn migrate --local` does not re-run it: insert `20261216000000` / `battle_rankings` into `supabase_migrations.schema_migrations`.
4. Reload the PostgREST schema cache (restart the local REST container or `notify pgrst, 'reload schema'`).
5. `node scripts/pokemon-battle/rankings-local-audit.mjs` now passes the first check and fails the second with "no gym battle yet". That failure is expected here.

## 2. Scenarios (play them in the app, then audit)

Record, for each, whether the battle was **played by the engine** or whether a fixture was used. Do not mix the two in one report.

| # | Do | Expect |
|---|---|---|
| A | Account 1, team of 1–2: start a Gym battle and win it with Auto or manually. | Ticket `won`. After the result card: audit passes "every claimed gym ticket has a snapshot". Panel shows the opponent under its region/Gym with the roster. |
| B | Account 1: start a second Gym battle, and **before it ends** change the team and equip/unequip an item in another tab. Finish it. | The stored snapshot still shows the team and item from the moment of the claim. Compare it with the panel card. |
| C | Account 1: lose a Gym battle on purpose. | No new row for that ticket on the panel; audit "never lists a ticket that was not won" stays PASS. |
| D | Account 1: win the same Gym again with fewer turns, then again with more. | Still ONE entry for the account; the fewest-turns result is kept. Reload shows the same order. |
| E | Account 1: reload the result screen / repeat the finish call for a finished ticket. | No duplicate entry, no second reward. |
| F | Account 2 (different roster, fewer eligible Pokémon): open Quản lý đội hình → Bảng phong thần → pick the Gym from A. | Account 1's entry is listed as "Huấn luyện viên" (no email, no id). Preview shows `Ghép được x/y`, lists missing species and slot overflow. |
| G | Account 2: press "Xác nhận thay đội đang chỉnh". NOTE: the team manager autosaves the edited teams when the sheet closes by any route ("Lưu" or "Đóng"); there is no cancel. | After close or Lưu the saved team contains only Account 2's own eligible Pokémon, reload keeps it. Moves, roles and held items were NOT changed. Remember the account's original team first so it can be restored: removing a Pokémon above the level gate cannot be undone in the UI. |
| H | Account 2 with the migration not applied (or REST container stopped): open the panel. | The retry message appears; the rest of the team manager works. |
| I | Pre-migration history: any Gym battle claimed before step 1. | Has no snapshot and is not on the panel; nothing is reconstructed from the current team. |

After each of A–E run `node scripts/pokemon-battle/rankings-local-audit.mjs`.

## 3. Browser check (320 px and desktop)

With the team manager open: `import('/scripts/pokemon-battle/rankings-browser-check.mjs').then(m => m.checkRankingsBrowser())`. It passes when the disclaimer is present, no percentage, email or UUID is visible, every control is at least 44 px, and the panel does not overflow. It returns the number of entries, so the report can say whether a real ranking was on screen.

## 4. Report

State per scenario: passed / failed / not run, and for the evidence whether it was an engine-played battle or a fixture. Anything not run stays "not verified". A failing scenario gets a reproduction and a regression test before it is fixed.

## 5. Not covered by this script

Physical phone and native browser zoom; production-scale data; a server-side replay of the battle (so the ranking can be forged by a modified client); the win-probability model (still blocked by its calibration gate).
