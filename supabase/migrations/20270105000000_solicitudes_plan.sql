-- Solicitudes de plan (RF-161 a RF-163, docs/extension-suscripciones.html). El jugador
-- pide un plan desde «Plan» en su perfil y el Admin la aprueba (se activa como si lo
-- hiciera él a mano) o la rechaza con un motivo. Una sola solicitud pendiente por jugador.

create table public.plan_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_key text not null references public.plans (key),
  months int not null check (months between 1 and 12),
  note text check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  admin_note text check (char_length(admin_note) <= 300),
  subscription_id uuid references public.subscriptions (id) on delete set null,
  check (plan_key <> 'free')
);
create unique index plan_requests_one_pending on public.plan_requests (user_id) where status = 'pending';
create index plan_requests_status on public.plan_requests (status, created_at);
alter table public.plan_requests enable row level security;
create policy "ver solicitudes de plan" on public.plan_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- Pedir un plan (RF-161). Si es el que ya tiene, es una renovación.
create or replace function public.request_plan(p_plan text, p_months int, p_note text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  pl plans;
  who text;
  rid uuid;
begin
  if (select role from profiles where id = me) = 'admin' then
    raise exception 'La cuenta de administración no necesita plan';
  end if;
  select * into pl from plans where key = p_plan;
  if not found or pl.key = 'free' or not pl.is_active then raise exception 'Elige un plan de pago'; end if;
  if p_months not in (1, 3, 6, 12) then raise exception 'Elige una duración de 1, 3, 6 o 12 meses'; end if;
  if exists (select 1 from plan_requests where user_id = me and status = 'pending') then
    raise exception 'Ya tienes una solicitud pendiente. Retírala para pedir otra.';
  end if;

  insert into plan_requests (user_id, plan_key, months, note)
  values (me, p_plan, p_months, nullif(btrim(p_note), ''))
  returning id into rid;

  select alias into who from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  select a.id, 'plan_requested',
         format('%s pide el plan %s', who, pl.name),
         format('%s.%s', case when p_months = 1 then '1 mes' else p_months || ' meses' end,
                coalesce(' «' || nullif(btrim(p_note), '') || '»', '')),
         '/admin/suscripciones'
  from profiles a where a.role = 'admin' and a.is_active;
  return rid;
end $$;

create or replace function public.cancel_plan_request(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update plan_requests set status = 'cancelled', resolved_at = now()
  where id = p_id and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Esa solicitud ya no está pendiente'; end if;
end $$;

-- Aprobar o rechazar (RF-162). Al aprobar se activa el plan con admin_grant_subscription
-- (que avisa al jugador). Si pide un plan distinto del que tiene, el nuevo sustituye al
-- actual desde hoy: se cancelan sus otras suscripciones en vigor.
create or replace function public.admin_resolve_plan_request(p_id uuid, p_approve boolean, p_amount numeric, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r plan_requests;
  pl plans;
  sid uuid;
begin
  if not public.is_admin() then raise exception 'Solo el Admin resuelve solicitudes'; end if;
  select * into r from plan_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'Esa solicitud ya no está pendiente'; end if;
  select * into pl from plans where key = r.plan_key;

  if p_approve then
    update subscriptions set cancelled_at = now()
    where user_id = r.user_id and plan_key <> r.plan_key and cancelled_at is null and ends_at > now();
    sid := public.admin_grant_subscription(r.user_id, r.plan_key, r.months, null, p_amount,
             coalesce(nullif(btrim(p_note), ''), 'Solicitud del jugador'));
    update plan_requests set status = 'approved', resolved_at = now(), resolved_by = auth.uid(),
                             admin_note = nullif(btrim(p_note), ''), subscription_id = sid
    where id = p_id;
  else
    update plan_requests set status = 'rejected', resolved_at = now(), resolved_by = auth.uid(),
                             admin_note = nullif(btrim(p_note), '')
    where id = p_id;
    insert into notifications (user_id, kind, title, body, url)
    values (r.user_id, 'plan_request_rejected', format('No se aprobó tu solicitud del plan %s', pl.name),
            coalesce(nullif(btrim(p_note), ''), 'Habla con el administrador para saber más.'), '/perfil/plan');
  end if;

  perform public.log_action('platform', null, case when p_approve then 'plan_request.approved' else 'plan_request.rejected' end,
    jsonb_build_object('user', r.user_id, 'plan', pl.name, 'months', r.months));
end $$;

revoke execute on function public.request_plan(text, int, text), public.cancel_plan_request(uuid),
  public.admin_resolve_plan_request(uuid, boolean, numeric, text) from public, anon;
grant execute on function public.request_plan(text, int, text), public.cancel_plan_request(uuid),
  public.admin_resolve_plan_request(uuid, boolean, numeric, text) to authenticated;
