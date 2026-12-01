-- Módulo de perfil: avatares (RF-06) y estadísticas del perfil público (RF-08).

-- ───────────────────────── Avatares ─────────────────────────
-- Bucket público de lectura. Cada usuario solo escribe en su carpeta: avatars/<user_id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "avatar: ver el propio" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar: subir el propio" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar: reemplazar el propio" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar: borrar el propio" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ───────────────────────── Estadísticas del jugador ─────────────────────────
-- Una fila por jugador: récord de partidas (sin byes), posición en el ranking y torneos.
create or replace view public.player_stats with (security_invoker = true) as
select
  p.id as player_id,
  r.position as ranking_position,
  coalesce(m.wins, 0) as wins,
  coalesce(m.draws, 0) as draws,
  coalesce(m.losses, 0) as losses,
  coalesce(t.played, 0) as tournaments_played,
  coalesce(t.tops, 0) as tops,
  coalesce(t.titles, 0) as titles
from public.profiles p
left join public.ranking r on r.id = p.id
left join lateral (
  select
    count(*) filter (where mine > theirs) as wins,
    count(*) filter (where mine = theirs) as draws,
    count(*) filter (where mine < theirs) as losses
  from (
    select
      case when x.player1_id = p.id then x.player1_games else x.player2_games end as mine,
      case when x.player1_id = p.id then x.player2_games else x.player1_games end as theirs
    from public.matches x
    where x.status = 'confirmed'
      and x.player2_id is not null
      and p.id in (x.player1_id, x.player2_id)
  ) games
) m on true
left join lateral (
  select
    count(*) as played,
    count(*) filter (where reg.final_position <= nullif(tt.top_cut, 0)) as tops,
    count(*) filter (where reg.final_position = 1) as titles
  from public.registrations reg
  join public.tournaments tt on tt.id = reg.tournament_id
  where reg.player_id = p.id
    and tt.status = 'finished'
    and reg.status in ('confirmed', 'dropped', 'disqualified')
) t on true;
