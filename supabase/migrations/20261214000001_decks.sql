-- Decks de los jugadores (RF-51 a RF-57). Cada jugador puede tener hasta 3 decks,
-- con Main, Extra y Side. Las reglas viven aquí: máximo de decks por jugador, máximo
-- de 3 copias y zona correcta (al escribir), tamaños y banlist TCG (al leer, para que
-- un cambio de banlist se refleje tras la siguiente sincronización).

-- ───────────────────────── Tablas ─────────────────────────
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  description text check (char_length(description) <= 500),
  cover_card_id integer references public.cards(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index decks_owner on public.decks (owner_id);
create index decks_cover on public.decks (cover_card_id) where cover_card_id is not null;

create table public.deck_cards (
  deck_id uuid not null references public.decks(id) on delete cascade,
  card_id integer not null references public.cards(id),  -- la sincronización nunca borra cartas
  zone text not null check (zone in ('main', 'extra', 'side')),
  quantity smallint not null check (quantity between 1 and 3),
  primary key (deck_id, card_id, zone)
);
create index deck_cards_card on public.deck_cards (card_id);

-- Máximo de decks por jugador.
create or replace function public.max_decks() returns integer
language sql immutable as $$ select 3 $$;

create or replace function public.enforce_deck_limit() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Bloqueo por jugador: dos altas a la vez no pueden saltarse el límite.
  perform pg_advisory_xact_lock(hashtext('decks:' || new.owner_id::text));
  if (select count(*) from decks where owner_id = new.owner_id) >= max_decks() then
    raise exception 'Solo puedes tener % decks. Borra uno para crear otro.', max_decks()
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger decks_limit before insert on public.decks
  for each row execute function public.enforce_deck_limit();

create or replace function public.touch_deck() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger decks_touch before update on public.decks
  for each row execute function public.touch_deck();

-- ───────────────────────── Permisos ─────────────────────────
-- Cualquiera con sesión ve los decks (se muestran en el perfil); solo el dueño los cambia.
-- Las cartas del deck se escriben solo mediante las RPC de abajo.
alter table public.decks enable row level security;
create policy "leer decks" on public.decks for select to authenticated using (true);
create policy "crear mi deck" on public.decks for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "editar mi deck" on public.decks for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "borrar mi deck" on public.decks for delete to authenticated
  using (owner_id = (select auth.uid()));

alter table public.deck_cards enable row level security;
create policy "leer cartas de decks" on public.deck_cards for select to authenticated using (true);

-- ───────────────────────── Escribir cartas ─────────────────────────
-- Comprueba que el deck es tuyo y que la zona vale para la carta. Devuelve la zona final:
-- una carta de Extra pedida en Main va al Extra, y al revés.
create or replace function public.check_deck_card(p_deck uuid, p_card integer, p_zone text)
returns text
language plpgsql stable set search_path = public as $$
declare
  v_extra boolean;
begin
  if not exists (select 1 from decks where id = p_deck and owner_id = auth.uid()) then
    raise exception 'Ese deck no es tuyo.' using errcode = '42501';
  end if;
  select is_extra into v_extra from cards where id = p_card;
  if not found then raise exception 'Esa carta no está en el catálogo.'; end if;
  if p_zone not in ('main', 'extra', 'side') then raise exception 'Zona no válida.'; end if;
  if p_zone = 'side' then return 'side'; end if;
  return case when v_extra then 'extra' else 'main' end;
end $$;

-- Pone la cantidad de una carta en una zona (0 la quita). Rechaza más de 3 copias
-- entre todas las zonas. Devuelve la zona en la que quedó.
create or replace function public.set_deck_card(p_deck uuid, p_card integer, p_zone text, p_quantity integer)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_zone text := check_deck_card(p_deck, p_card, p_zone);
  v_other integer;
begin
  if p_quantity < 0 or p_quantity > 3 then raise exception 'La cantidad va de 0 a 3.'; end if;
  perform 1 from decks where id = p_deck for update;
  select coalesce(sum(quantity), 0) into v_other from deck_cards
    where deck_id = p_deck and card_id = p_card and zone <> v_zone;
  if v_other + p_quantity > 3 then
    raise exception 'Como máximo 3 copias de una carta entre Main, Extra y Side.' using errcode = 'P0001';
  end if;
  if p_quantity = 0 then
    delete from deck_cards where deck_id = p_deck and card_id = p_card and zone = v_zone;
  else
    insert into deck_cards (deck_id, card_id, zone, quantity) values (p_deck, p_card, v_zone, p_quantity)
    on conflict (deck_id, card_id, zone) do update set quantity = excluded.quantity;
  end if;
  update decks set updated_at = now() where id = p_deck;
  return v_zone;
end $$;

-- Mueve copias entre el Side y su zona natural (Main o Extra).
create or replace function public.move_deck_card(p_deck uuid, p_card integer, p_from text, p_to text, p_quantity integer default 1)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_from text := check_deck_card(p_deck, p_card, p_from);
  v_to text := check_deck_card(p_deck, p_card, p_to);
  v_have integer;
begin
  if v_from = v_to then return; end if;
  perform 1 from decks where id = p_deck for update;
  select quantity into v_have from deck_cards where deck_id = p_deck and card_id = p_card and zone = v_from;
  if coalesce(v_have, 0) < p_quantity or p_quantity < 1 then raise exception 'No hay tantas copias para mover.'; end if;
  if v_have = p_quantity then
    delete from deck_cards where deck_id = p_deck and card_id = p_card and zone = v_from;
  else
    update deck_cards set quantity = quantity - p_quantity where deck_id = p_deck and card_id = p_card and zone = v_from;
  end if;
  insert into deck_cards (deck_id, card_id, zone, quantity) values (p_deck, p_card, v_to, p_quantity)
  on conflict (deck_id, card_id, zone) do update set quantity = deck_cards.quantity + excluded.quantity;
  update decks set updated_at = now() where id = p_deck;
end $$;

-- Sustituye todo el contenido del deck (importar .ydk, RF-56). p_cards es una lista de
-- passcodes por zona: {"main": [...], "extra": [...], "side": [...]}, con repeticiones.
-- Los passcodes de ilustraciones alternativas cuentan como su carta. Devuelve cuántas
-- copias se importaron y los passcodes que no están en el catálogo.
create or replace function public.import_deck(p_deck uuid, p_cards jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_unknown integer[];
  v_over text;
  v_total integer;
begin
  if not exists (select 1 from decks where id = p_deck and owner_id = auth.uid()) then
    raise exception 'Ese deck no es tuyo.' using errcode = '42501';
  end if;

  drop table if exists _import, _rows;
  create temp table _import on commit drop as
  select z.key as zone, p.value::integer as passcode,
         (select c.id from cards c where c.id = p.value::integer or p.value::integer = any(c.image_ids)
          order by (c.id = p.value::integer) desc limit 1) as card_id
  from jsonb_each(p_cards) z, jsonb_array_elements_text(z.value) p
  where z.key in ('main', 'extra', 'side') and p.value ~ '^[0-9]{1,10}$';

  select array_agg(distinct passcode) into v_unknown from _import where card_id is null;

  -- Zona final: Main/Extra según la carta; Side se respeta.
  create temp table _rows on commit drop as
  select i.card_id,
         case when i.zone = 'side' then 'side' when c.is_extra then 'extra' else 'main' end as zone,
         count(*)::integer as quantity
  from _import i join cards c on c.id = i.card_id
  group by 1, 2;

  select coalesce(c.name_es, c.name) into v_over
  from _rows r join cards c on c.id = r.card_id
  group by c.id, c.name_es, c.name having sum(r.quantity) > 3 limit 1;
  if v_over is not null then
    raise exception 'El deck tiene más de 3 copias de «%».', v_over using errcode = 'P0001';
  end if;

  delete from deck_cards where deck_id = p_deck;
  insert into deck_cards (deck_id, card_id, zone, quantity) select p_deck, card_id, zone, quantity from _rows;
  update decks set updated_at = now() where id = p_deck;
  select coalesce(sum(quantity), 0) into v_total from _rows;
  return jsonb_build_object('imported', v_total, 'unknown', coalesce(to_jsonb(v_unknown), '[]'::jsonb));
end $$;

-- ───────────────────────── Legalidad (RF-53) ─────────────────────────
-- {legal, reasons: [...], main, extra, side}. Se calcula al leer.
create or replace function public.deck_legality(p_deck uuid)
returns jsonb
language sql stable set search_path = public as $$
  with counts as (
    select
      coalesce(sum(quantity) filter (where zone = 'main'), 0)::integer as main,
      coalesce(sum(quantity) filter (where zone = 'extra'), 0)::integer as extra,
      coalesce(sum(quantity) filter (where zone = 'side'), 0)::integer as side
    from deck_cards where deck_id = p_deck
  ),
  per_card as (
    select coalesce(c.name_es, c.name) as name, c.ban_tcg, sum(dc.quantity)::integer as copies
    from deck_cards dc join cards c on c.id = dc.card_id
    where dc.deck_id = p_deck
    group by c.id, c.name_es, c.name, c.ban_tcg
  ),
  reasons as (
    select format('Main: %s de 40 mínimo', main) as r, 1 as o from counts where main < 40
    union all select format('Main: %s de 60 máximo', main), 1 from counts where main > 60
    union all select format('Extra: %s de 15 máximo', extra), 2 from counts where extra > 15
    union all select format('Side: %s de 15 máximo', side), 3 from counts where side > 15
    union all select format('«%s» está prohibida', name), 4 from per_card where ban_tcg = 'Forbidden'
    union all select format('«%s»: %s copias, limitada a 1', name, copies), 5 from per_card where ban_tcg = 'Limited' and copies > 1
    union all select format('«%s»: %s copias, semilimitada a 2', name, copies), 6 from per_card where ban_tcg = 'Semi-Limited' and copies > 2
  )
  select jsonb_build_object(
    'legal', not exists (select 1 from reasons),
    'reasons', coalesce((select jsonb_agg(r order by o, r) from reasons), '[]'::jsonb),
    'main', main, 'extra', extra, 'side', side
  ) from counts;
$$;

-- Resumen de cada deck para listas y perfiles: tamaños, legalidad y portada.
create or replace view public.deck_summaries with (security_invoker = true) as
select d.id, d.owner_id, d.name, d.description, d.cover_card_id, d.updated_at,
       coalesce(cv.image_ids[1], d.cover_card_id) as cover_image_id,
       public.deck_legality(d.id) as legality
from public.decks d
left join public.cards cv on cv.id = d.cover_card_id;

revoke execute on function public.max_decks, public.enforce_deck_limit, public.touch_deck,
  public.check_deck_card, public.set_deck_card, public.move_deck_card, public.import_deck,
  public.deck_legality from public, anon;
grant execute on function public.max_decks, public.set_deck_card, public.move_deck_card,
  public.import_deck, public.deck_legality to authenticated;
