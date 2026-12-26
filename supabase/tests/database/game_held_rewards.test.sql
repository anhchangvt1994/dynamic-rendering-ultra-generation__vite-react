begin;
select no_plan();
-- These tests catch missing grants, rerolls, legacy backfill and leaked internal privileges.
select is(public.game_held_rules(), '{"combo":0.30,"special":0.65,"minigame":[0.20,0.25,0.30],"lucky-spin":0.20,"tiers":[60,30,10,0]}'::jsonb, 'approved per-event rates and tier weights');
select ok(not has_function_privilege('authenticated','public.game_give_held(uuid,text,integer)','execute'), 'players cannot call the grant helper');
select ok(not has_function_privilege('anon','public.game_give_held(uuid,text,integer)','execute'), 'guests cannot grant items');
select ok(not has_function_privilege('authenticated','public.quiz_answer_before_game_held(uuid,smallint)','execute'), 'old quiz entry is private');
select ok(not has_function_privilege('authenticated','public.minigame_settle_before_game_held(uuid,text)','execute'), 'old settlement stays private');

insert into auth.users(id,email) values ('f1000000-0000-4000-8000-000000000001','game-held@example.invalid'),('f1000000-0000-4000-8000-000000000002','game-held-other@example.invalid');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select public.trainer_grant_xp('f1000000-0000-4000-8000-000000000001',0);
create temp table results(k text primary key, v jsonb);
-- Thresholds use the real random stream and literal expectations, independently of the rules helper.
select setseed(0.1);
insert into results values ('threshold-no',public.game_give_held('f1000000-0000-4000-8000-000000000001','combo',1));
select is((select v from results where k='threshold-no'),'{}'::jsonb,'a draw above 30% grants nothing');
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','unknown',1),'{}'::jsonb,'unknown source grants nothing');
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',0),'{}'::jsonb,'invalid difficulty grants nothing');
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',4),'{}'::jsonb,'difficulty cannot exceed three');

-- Literal seeded draws straddle each approved probability (Postgres17 random stream).
select setseed(-0.7);
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',1),'{}'::jsonb,'23.5% draw misses easy 20%');
select setseed(-0.7);
select isnt(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',2),'{}'::jsonb,'23.5% draw hits medium 25%');
select setseed(-0.1);
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',2),'{}'::jsonb,'27.8% draw misses medium 25%');
select setseed(-0.1);
select isnt(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',3),'{}'::jsonb,'27.8% draw hits hard 30%');
select setseed(-0.2);
select isnt(public.game_give_held('f1000000-0000-4000-8000-000000000001','minigame',1),'{}'::jsonb,'14.9% draw hits easy 20%');
select setseed(-0.1);
select isnt(public.game_give_held('f1000000-0000-4000-8000-000000000001','combo',1),'{}'::jsonb,'27.8% draw hits combo 30%');
select setseed(-0.6);
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','combo',1),'{}'::jsonb,'31.9% draw misses combo 30%');
select setseed(0.7);
select isnt(public.game_give_held('f1000000-0000-4000-8000-000000000001','special',1),'{}'::jsonb,'64.3% draw hits special 65%');
select setseed(0.3);
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','special',1),'{}'::jsonb,'66.3% draw misses special 65%');
select setseed(-0.2);
select isnt(public.game_give_held('f1000000-0000-4000-8000-000000000001','lucky-spin',1),'{}'::jsonb,'14.9% draw hits spin 20%');
select setseed(-0.7);
select is(public.game_give_held('f1000000-0000-4000-8000-000000000001','lucky-spin',1),'{}'::jsonb,'23.5% draw misses spin 20%');

-- Deterministic guaranteed drops only inside this rollback transaction. Grant/settlement logic stays real.
create or replace function public.game_held_rules() returns jsonb language sql immutable set search_path='' as $$ select '{"combo":1,"special":1,"minigame":[1,1,1],"lucky-spin":1,"tiers":[60,30,10,0]}'::jsonb $$;
insert into results values ('grant',public.game_give_held('f1000000-0000-4000-8000-000000000001','combo',1));
select is((select sum(value::int)::int from results,jsonb_each_text(v) where k='grant'),1,'one event grants exactly one item');
select ok(not exists(select 1 from public.held_bag b join public.held_items i on i.id=b.item_id where b.user_id='f1000000-0000-4000-8000-000000000001' and i.tier=4),'tier four never drops');

-- No Pokémon required: valid account minigame rounds support nullable individual_id.
do $$ begin
for n in 1..3 loop
  insert into public.minigame_rounds(id,user_id,game,difficulty,seed,layout,progress,deadline)
  values (('f3000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'f1000000-0000-4000-8000-000000000001','candy',n,1,'{}','{}',now()+interval '300 seconds');
  insert into results values ('difficulty-'||n,public.minigame_settle(('f3000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'won'));
end loop;
end $$;
select is((select count(*)::int from results where k like 'difficulty-%' and v->'held'<>'{}'::jsonb),3,'each difficulty grants held on a win');
select ok((select bool_and(v ?& array['gifts','exp','xp','cost','tp']) from results where k like 'difficulty-%'),'normal reward receipt fields are preserved');
create temp table stock as select * from public.held_bag where user_id='f1000000-0000-4000-8000-000000000001';
select is(public.minigame_settle('f3000000-0000-4000-8000-000000000001','won'),(select v from results where k='difficulty-1'),'retry returns the same entire receipt');
select results_eq('select item_id,count from public.held_bag where user_id=''f1000000-0000-4000-8000-000000000001'' order by item_id','select item_id,count from stock order by item_id','retry does not change held stock');

-- Queue fixtures closed, then open/settle one at a time to respect one-open-round index.
insert into public.minigame_rounds(id,user_id,game,difficulty,seed,layout,progress,deadline,held_reward_version,status)
select id::uuid,user_id::uuid,game,difficulty,seed,layout::jsonb,progress::jsonb,deadline,version,'expired' from (values
('f3000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000001','candy',1,1,'{}','{}',now()+interval '300 seconds',0),
('f3000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000001','candy',1,1,'{}','{}',now()+interval '300 seconds',1),
('f3000000-0000-4000-8000-000000000006','f1000000-0000-4000-8000-000000000001','lucky-spin',1,1,'{}','{"spun":false,"spins":[]}',now()+interval '300 seconds',1),
('f3000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000001','lucky-spin',1,1,'{}','{"spun":true,"spins":[{},{},{}],"rewards":{"xp":1,"items":[]}}',now()+interval '300 seconds',1)) as fixtures(id,user_id,game,difficulty,seed,layout,progress,deadline,version);
update public.minigame_rounds set status='open' where id='f3000000-0000-4000-8000-000000000004';
select is(coalesce(public.minigame_settle('f3000000-0000-4000-8000-000000000004','won')->'held','{}'),'{}'::jsonb,'old open round is not backfilled');
update public.minigame_rounds set status='open' where id='f3000000-0000-4000-8000-000000000005';
select is(public.minigame_settle('f3000000-0000-4000-8000-000000000005','lost')->'held','{}'::jsonb,'loss grants no held item');
update public.minigame_rounds set status='open' where id='f3000000-0000-4000-8000-000000000006';
select is(public.minigame_settle('f3000000-0000-4000-8000-000000000006','expired')->'held','{}'::jsonb,'incomplete spin grants no held item even if legacy status says won');
update public.minigame_rounds set status='open' where id='f3000000-0000-4000-8000-000000000007';
select isnt(public.minigame_settle('f3000000-0000-4000-8000-000000000007','won')->'held','{}'::jsonb,'completed three-spin round grants once');

-- Real quiz answer produces both milestones, credits items and persists them across reload.
select public.quiz_time_window('f1000000-0000-4000-8000-000000000001');
update public.quiz_players set streak=4,records=9 where user_id='f1000000-0000-4000-8000-000000000001';
insert into public.quiz_rounds(id,user_id,answer_id,options,veil,hard,range_from,range_to,gifts,bonus_slot,duration_ms,started_at)
values ('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001',25,array[25,1,4,7],'warp',false,1,151,array['rare-candy','rare-candy','rare-candy','rare-candy'],3,10000,clock_timestamp()-interval '1 second');
insert into results values ('quiz',public.quiz_answer('f4000000-0000-4000-8000-000000000001',25::smallint));
select is((select jsonb_array_length(v->'chests') from results where k='quiz'),2,'both quiz milestones still award chests');
select is((select count(*)::int from results,jsonb_array_elements(v->'chests') c where k='quiz' and c->'held'<>'{}'::jsonb),2,'both chests independently carry one held drop');
select is((select count(*)::int from public.quiz_unopened_chests where round_id='f4000000-0000-4000-8000-000000000001' and held<>'{}'::jsonb),2,'held results persist for reload');
select ok((select bool_and(c ? 'held') from jsonb_array_elements(public.quiz_unopened('f1000000-0000-4000-8000-000000000001')) c),'status returns held maps');
select throws_ok($$select public.quiz_answer('f4000000-0000-4000-8000-000000000001',25::smallint)$$,'P0001','answered','quiz retry cannot reroll');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.quiz_answer('f4000000-0000-4000-8000-000000000001',25::smallint)$$,'P0001','no_round','other account cannot claim a quiz round');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
-- Old quiz rounds still produce ordinary gifts/chests, but never held rewards.
update public.quiz_players set streak=4,records=0 where user_id='f1000000-0000-4000-8000-000000000001';
insert into public.quiz_rounds(id,user_id,answer_id,options,veil,hard,range_from,range_to,gifts,bonus_slot,duration_ms,started_at,held_reward_version)
values ('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000001',25,array[25,1,4,7],'warp',false,1,151,array['rare-candy','rare-candy','rare-candy','rare-candy'],3,10000,clock_timestamp()-interval '1 second',0);
insert into results values ('legacy-quiz',public.quiz_answer('f4000000-0000-4000-8000-000000000002',25::smallint));
select is((select v->>'gift' from results where k='legacy-quiz'),'rare-candy','old quiz retains its ordinary gift');
select ok((select not (v->'chests'->0 ? 'held') from results where k='legacy-quiz'),'old quiz round is not backfilled');
select is((select held from public.quiz_unopened_chests where round_id='f4000000-0000-4000-8000-000000000002'),'{}'::jsonb,'legacy chest remains without held');
insert into public.quiz_rounds(id,user_id,answer_id,options,veil,hard,range_from,range_to,gifts,bonus_slot,duration_ms,started_at)
values ('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000001',25,array[25,1,4,7],'warp',false,1,151,array['rare-candy','rare-candy','rare-candy','rare-candy'],3,10000,clock_timestamp()-interval '1 second');
insert into results values ('wrong-quiz',public.quiz_answer('f4000000-0000-4000-8000-000000000003',1::smallint));
select is((select v->'chests' from results where k='wrong-quiz'),'[]'::jsonb,'wrong answer creates no held event');
-- A persisted no-drop receipt cannot reroll after the rules change.
create or replace function public.game_held_rules() returns jsonb language sql immutable set search_path='' as $$ select '{"combo":0,"special":0,"minigame":[0,0,0],"lucky-spin":0,"tiers":[60,30,10,0]}'::jsonb $$;
insert into public.minigame_rounds(id,user_id,game,difficulty,seed,layout,progress,deadline)
values ('f3000000-0000-4000-8000-000000000008','f1000000-0000-4000-8000-000000000001','candy',1,1,'{}','{}',now()+interval '300 seconds');
insert into results values ('no-drop',public.minigame_settle('f3000000-0000-4000-8000-000000000008','won'));
select is((select v->'held' from results where k='no-drop'),'{}'::jsonb,'no-drop is explicitly persisted');
create or replace function public.game_held_rules() returns jsonb language sql immutable set search_path='' as $$ select '{"combo":1,"special":1,"minigame":[1,1,1],"lucky-spin":1,"tiers":[60,30,10,0]}'::jsonb $$;
select is(public.minigame_settle('f3000000-0000-4000-8000-000000000008','won'),(select v from results where k='no-drop'),'no-drop receipt never rerolls');
-- Opening a chest only dismisses it, and cannot credit items a second time.
truncate stock;
insert into stock select * from public.held_bag where user_id='f1000000-0000-4000-8000-000000000001';
select public.quiz_open_chests('f4000000-0000-4000-8000-000000000001');
select public.quiz_open_chests('f4000000-0000-4000-8000-000000000001');
select results_eq('select item_id,count from public.held_bag where user_id=''f1000000-0000-4000-8000-000000000001'' order by item_id','select item_id,count from stock order by item_id','opening and reopening does not grant again');
select * from finish();
rollback;
