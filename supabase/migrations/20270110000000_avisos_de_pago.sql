-- RF-155: el Admin decide desde Planes qué avisos son de pago y desde qué plan.
-- notification_kind_plans y el trigger notifications_plan_filter ya existen (20270104000000).

-- Avisos de jugador que se pueden reservar a un plan. Los de suscripciones y los del
-- Admin no: avisan de pagos o de tareas y tienen que llegar siempre.
create or replace function private.payable_notification_kinds()
returns text[] language sql immutable as $$
  select array[
    'tournament_reminder', 'round_paired', 'result_reported', 'result_resolved', 'waitlist_promoted', 'tournament_cancelled',
    'challenge_received', 'open_challenge', 'challenge_accepted', 'challenge_declined', 'challenge_cancelled',
    'challenge_expired', 'duel_reported', 'duel_confirmed', 'duel_disputed', 'duel_resolved', 'duel_cancelled',
    'recipe_illegal', 'recipe_commented',
    'achievement_earned', 'new_follower', 'post_liked', 'post_commented', 'comment_replied', 'post_shared', 'mentioned',
    'app_released']
$$;

-- p_rules: {"kind": "plan_key" | null}. null (o el plan más barato) quita la restricción.
create or replace function public.admin_set_notification_plans(p_rules jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  lowest text;
  before jsonb;
begin
  if not public.is_admin() then raise exception 'Solo el Admin decide qué avisos son de pago'; end if;
  if jsonb_typeof(p_rules) <> 'object' then raise exception 'Formato no válido'; end if;
  select key into lowest from plans order by sort limit 1;
  select coalesce(jsonb_object_agg(kind, min_plan), '{}') into before from notification_kind_plans;

  for r in select key, value #>> '{}' as plan from jsonb_each(p_rules) loop
    if not (r.key = any (private.payable_notification_kinds())) then
      raise exception 'El aviso % no se puede reservar a un plan', r.key;
    end if;
    if r.plan is null or r.plan = '' or r.plan = lowest then
      delete from notification_kind_plans where kind = r.key;
    elsif not exists (select 1 from plans where key = r.plan) then
      raise exception 'El plan % no existe', r.plan;
    else
      insert into notification_kind_plans (kind, min_plan) values (r.key, r.plan)
      on conflict (kind) do update set min_plan = excluded.min_plan;
    end if;
  end loop;

  perform public.log_action('platform', null, 'notification_plans.updated',
    jsonb_build_object('before', before,
      'after', (select coalesce(jsonb_object_agg(kind, min_plan), '{}') from notification_kind_plans)));
  return (select count(*) from notification_kind_plans);
end $$;
revoke execute on function public.admin_set_notification_plans(jsonb) from public, anon;
grant execute on function public.admin_set_notification_plans(jsonb) to authenticated;

-- El Admin no tiene plan: sus avisos (versiones nuevas, duelos en disputa…) no se filtran nunca.
create or replace function private.notifications_plan_filter()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  need int;
begin
  select p.sort into need from notification_kind_plans k join plans p on p.key = k.min_plan where k.kind = new.kind;
  if need is null then return new; end if;
  if exists (select 1 from profiles where id = new.user_id and role = 'admin') then return new; end if;
  if (select sort from plans where key = private.plan_of(new.user_id)) < need then return null; end if;
  return new;
end $$;
