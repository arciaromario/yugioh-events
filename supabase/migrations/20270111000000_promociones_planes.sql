-- RF-165: promociones de los planes, configuradas por el Admin. El precio es informativo
-- (se cobra por fuera), así que la promoción también: un texto destacado, un precio
-- rebajado y, si se quiere, las fechas en que vale. La solicitud guarda con qué promoción
-- se pidió, para que el Admin sepa qué cobrar aunque la promoción ya haya terminado.

alter table public.plans
  add column promo_label text check (char_length(promo_label) <= 40),
  add column promo_price_text text check (char_length(promo_price_text) <= 40),
  add column promo_starts_at timestamptz,
  add column promo_ends_at timestamptz,
  add constraint plans_promo_dates check (promo_starts_at is null or promo_ends_at is null or promo_ends_at > promo_starts_at);

alter table public.plan_requests add column promo text check (char_length(promo) <= 90);

-- Texto de la promoción si vale ahora («Lanzamiento · 1,50 $ al mes»), o null.
create or replace function private.plan_promo(p plans)
returns text language sql stable as $$
  select case
    when (p.promo_label is not null or p.promo_price_text is not null)
     and (p.promo_starts_at is null or p.promo_starts_at <= now())
     and (p.promo_ends_at is null or p.promo_ends_at > now())
    then concat_ws(' · ', p.promo_label, p.promo_price_text)
  end
$$;

-- Poner, cambiar o quitar (todo vacío) la promoción de un plan de pago.
create or replace function public.admin_set_plan_promo(p_key text, p_label text, p_price text,
                                                       p_starts timestamptz, p_ends timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
declare
  pl plans;
  v_label text := nullif(btrim(p_label), '');
  v_price text := nullif(btrim(p_price), '');
begin
  if not public.is_admin() then raise exception 'Solo el Admin pone promociones'; end if;
  select * into pl from plans where key = p_key;
  if not found then raise exception 'Ese plan no existe'; end if;
  if pl.key = 'free' then raise exception 'El plan gratis no lleva promoción'; end if;
  if v_label is null and v_price is null and (p_starts is not null or p_ends is not null) then
    raise exception 'Escribe el texto o el precio de la promoción';
  end if;
  if p_starts is not null and p_ends is not null and p_ends <= p_starts then
    raise exception 'La promoción tiene que terminar después de empezar';
  end if;
  if p_ends is not null and p_ends <= now() then raise exception 'La fecha de fin ya ha pasado'; end if;

  update plans set promo_label = v_label, promo_price_text = v_price,
                   promo_starts_at = case when v_label is null and v_price is null then null else p_starts end,
                   promo_ends_at = case when v_label is null and v_price is null then null else p_ends end
  where key = p_key;

  perform public.log_action('platform', null, case when v_label is null and v_price is null then 'plan.promo_removed' else 'plan.promo_set' end,
    jsonb_build_object('plan', pl.name, 'label', v_label, 'price', v_price, 'starts_at', p_starts, 'ends_at', p_ends));
end $$;
revoke execute on function public.admin_set_plan_promo(text, text, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_set_plan_promo(text, text, text, timestamptz, timestamptz) to authenticated;

-- Pedir un plan (RF-161), ahora guardando la promoción vigente (RF-165).
create or replace function public.request_plan(p_plan text, p_months int, p_note text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  pl plans;
  who text;
  rid uuid;
  v_promo text;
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
  v_promo := private.plan_promo(pl);

  insert into plan_requests (user_id, plan_key, months, note, promo)
  values (me, p_plan, p_months, nullif(btrim(p_note), ''), v_promo)
  returning id into rid;

  select alias into who from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  select a.id, 'plan_requested',
         format('%s pide el plan %s', who, pl.name),
         format('%s.%s%s', case when p_months = 1 then '1 mes' else p_months || ' meses' end,
                coalesce(' Con la promoción ' || v_promo || '.', ''),
                coalesce(' «' || nullif(btrim(p_note), '') || '»', '')),
         '/admin/suscripciones'
  from profiles a where a.role = 'admin' and a.is_active;
  return rid;
end $$;
