-- Insignia «Remontada» (RF-96, docs/insignias.html): ganar una partida con el gestor de
-- duelo habiendo ido 3000 LP o más por detrás. Lee los puntos de LP del resumen
-- (duel_summaries.summary, RF-109): en cada punto [ms, LP de player1, LP de player2].

insert into public.achievements (key, name, description, goal, icon, tier, grp, sort) values
  ('remontada', 'Remontada', 'Ganó una partida yendo 3000 LP o más por detrás.',
   'Gana una partida con el gestor yendo 3000 LP o más por detrás.', 'Undo2', 'plata', 'Duelos', 115);

-- ¿Ganó el jugador alguna partida, de una partida confirmada, yendo 3000 LP por detrás?
-- Un resumen mal formado no cuenta (y nunca rompe el reparto de insignias).
create or replace function public.has_comeback(p_player uuid)
returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1
    from duel_summaries s
    join matches m on m.id = s.match_id
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.summary -> 'games') = 'array' then s.summary -> 'games' else '[]' end) g
    where m.status = 'confirmed' and p_player in (m.player1_id, m.player2_id)
      and (g ->> 'winner') = case when m.player1_id = p_player then '0' else '1' end
      and jsonb_typeof(g -> 'points') = 'array'
      and (select max(case when g ->> 'winner' = '0' then (pt ->> 2)::numeric - (pt ->> 1)::numeric
                           else (pt ->> 1)::numeric - (pt ->> 2)::numeric end)
           from jsonb_array_elements(g -> 'points') pt
           where jsonb_typeof(pt) = 'array') >= 3000);
exception when others then
  return false;
end $$;

-- Revisa todas las condiciones y da las insignias que falten (idempotente). Con
-- p_backfill no avisa ni sale en la actividad. Devuelve cuántas dio.
create or replace function public.award_achievements(p_player uuid, p_backfill boolean default false)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  wins integer;
  earned text[] := '{}';
  k text;
  a achievements;
  given integer := 0;
begin
  if p_player is null then return 0; end if;
  select count(*) filter (where mine > theirs) into wins from player_results(p_player);

  if wins >= 1 then earned := array_append(earned, 'primera_victoria'); end if;
  if wins >= 10 then earned := array_append(earned, 'victorias_10'); end if;
  if wins >= 50 then earned := array_append(earned, 'victorias_50'); end if;
  if wins >= 100 then earned := array_append(earned, 'victorias_100'); end if;
  if wins >= 5 then
    declare best integer := best_win_streak(p_player);
    begin
      if best >= 5 then earned := array_append(earned, 'racha_5'); end if;
      if best >= 10 then earned := array_append(earned, 'racha_10'); end if;
    end;
  end if;
  if exists (
    select 1 from elo_history me
    join elo_history rv on rv.match_id = me.match_id and rv.player_id <> me.player_id
    join matches m on m.id = me.match_id
    where me.player_id = p_player and rv.elo_before >= me.elo_before + 200
      and (case when m.player1_id = p_player then m.player1_games > m.player2_games else m.player2_games > m.player1_games end)
  ) then earned := array_append(earned, 'matagigantes'); end if;
  if (select peak_elo from profiles where id = p_player) >= 1600 then earned := array_append(earned, 'elo_1600'); end if;
  if (select peak_elo from profiles where id = p_player) >= 1700 then earned := array_append(earned, 'elo_1700'); end if;
  if (select count(distinct rival_id) from player_results(p_player) where is_duel) >= 5 then earned := array_append(earned, 'rivales_5'); end if;
  if (select count(*) from duel_summaries s join matches m on m.id = s.match_id
      where m.status = 'confirmed' and p_player in (m.player1_id, m.player2_id)) >= 10 then earned := array_append(earned, 'gestor_10'); end if;
  if public.has_comeback(p_player) then earned := array_append(earned, 'remontada'); end if;

  if exists (select 1 from registrations r join tournaments t on t.id = r.tournament_id
             where r.player_id = p_player and t.status = 'finished' and r.final_position is not null) then
    earned := array_append(earned, 'primer_torneo');
  end if;
  if exists (select 1 from registrations r join tournaments t on t.id = r.tournament_id
             where r.player_id = p_player and t.status = 'finished' and r.final_position <= nullif(t.top_cut, 0)) then
    earned := array_append(earned, 'top');
  end if;
  if (select count(*) from registrations r join tournaments t on t.id = r.tournament_id
      where r.player_id = p_player and t.status = 'finished' and r.final_position = 1) >= 1 then earned := array_append(earned, 'campeon'); end if;
  if (select count(*) from registrations r join tournaments t on t.id = r.tournament_id
      where r.player_id = p_player and t.status = 'finished' and r.final_position = 1) >= 3 then earned := array_append(earned, 'tricampeon'); end if;
  if exists (
    select 1 from registrations r join tournaments t on t.id = r.tournament_id
    where r.player_id = p_player and t.status = 'finished' and r.final_position = 1
      and not exists (select 1 from matches m where m.tournament_id = t.id and m.status = 'confirmed'
                      and m.player2_id is not null and p_player in (m.player1_id, m.player2_id)
                      and (case when m.player1_id = p_player then m.player1_games < m.player2_games else m.player2_games < m.player1_games end))
  ) then earned := array_append(earned, 'invicto'); end if;

  if exists (select 1 from recipes where author_id = p_player) then earned := array_append(earned, 'primera_receta'); end if;
  if exists (select 1 from recipes where author_id = p_player and copies >= 10) then earned := array_append(earned, 'receta_copiada_10'); end if;
  if exists (select 1 from recipes r where r.author_id = p_player
             and (select count(*) from recipe_likes l where l.recipe_id = r.id) >= 10) then earned := array_append(earned, 'receta_likes_10'); end if;
  if (select count(*) from follows where followee_id = p_player) >= 5 then earned := array_append(earned, 'seguidores_5'); end if;

  foreach k in array earned loop
    insert into player_achievements (player_id, key, backfilled) values (p_player, k, p_backfill)
    on conflict do nothing;
    if found then
      given := given + 1;
      if not p_backfill then
        select * into a from achievements where key = k;
        insert into notifications (user_id, kind, title, body, url)
        values (p_player, 'achievement_earned', 'Nueva insignia: ' || a.name,
                a.description || ' Mírala en tu perfil.', '/perfil#insignias');
      end if;
    end if;
  end loop;
  return given;
end $$;

-- El resumen se guarda con upsert: también al actualizarlo.
drop trigger duel_summaries_achievements on public.duel_summaries;
create trigger duel_summaries_achievements after insert or update of summary on public.duel_summaries
  for each row execute function public.achievements_trigger();

revoke execute on function public.has_comeback from public, anon, authenticated;

-- Las remontadas de antes también cuentan (sin avisos).
select public.award_achievements(m.p, true)
from (select distinct unnest(array[m.player1_id, m.player2_id]) as p
      from duel_summaries s join matches m on m.id = s.match_id where m.status = 'confirmed') m
where m.p is not null;
