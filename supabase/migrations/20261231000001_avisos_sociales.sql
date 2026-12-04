-- Categoría «social» para los avisos del perfil social (RF-96, RF-97): nueva insignia
-- (achievement_earned) y nuevo seguidor (new_follower). Así el jugador puede silenciarlos
-- en el móvil como el resto (Perfil → Opciones). Amplía las funciones de
-- 20261230000000_recordatorio_y_preferencias.sql.

create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_kind in ('round_paired', 'result_reported', 'result_resolved') then 'partidas'
    when p_kind in ('waitlist_promoted', 'tournament_cancelled', 'tournament_reminder') then 'torneos'
    when p_kind = 'open_challenge' or p_kind like 'challenge\_%' or p_kind like 'duel\_%' then 'duelos'
    when p_kind like 'recipe\_%' then 'recetas'
    when p_kind in ('achievement_earned', 'new_follower') then 'social'
    when p_kind = 'app_released' then 'novedades'
  end
$$;

create or replace function public.set_push_muted(p_category text, p_muted boolean)
returns text[] language plpgsql security definer set search_path = public as $$
declare v text[];
begin
  if auth.uid() is null then raise exception 'Inicia sesión para cambiar tus avisos'; end if;
  if p_category not in ('partidas', 'torneos', 'duelos', 'recetas', 'social', 'novedades') then
    raise exception 'Tipo de aviso desconocido';
  end if;
  update profiles
     set push_muted = case when p_muted then array(select distinct unnest(push_muted || p_category))
                           else array_remove(push_muted, p_category) end
   where id = auth.uid()
  returning push_muted into v;
  return v;
end $$;
