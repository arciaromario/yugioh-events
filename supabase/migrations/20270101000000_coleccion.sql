-- Colección (RF-99 y RF-100 de docs/extension-jugador.html).
--
-- · collection: la carpeta de cada jugador, con las cartas que tiene y las que busca y
--   cuántas copias. Cada uno lee y escribe solo la suya; lo de los demás se ve mediante
--   funciones que nunca muestran a jugadores bloqueados ni cuentas admin (no juegan).
-- · card_holders(): quién tiene y quién busca una carta (ficha de la carta).
-- · collection_matches(): coincidencias con el resto de jugadores, en los dos sentidos.
-- · recipe_missing(): qué cartas de una receta te faltan según tu carpeta y quién las tiene.
-- · player_collection_summary(): cuántas cartas tiene y busca un jugador (su perfil).

create table public.collection (
  user_id uuid not null references public.profiles (id) on delete cascade,
  card_id integer not null references public.cards (id),  -- la sincronización nunca borra cartas
  kind text not null check (kind in ('have', 'want')),
  quantity smallint not null check (quantity between 1 and 99),
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id, kind)
);
create index collection_card on public.collection (card_id, kind);

alter table public.collection enable row level security;
create policy "ver mi carpeta" on public.collection for select to authenticated
  using (user_id = (select auth.uid()));
create policy "añadir a mi carpeta" on public.collection for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "cambiar mi carpeta" on public.collection for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "quitar de mi carpeta" on public.collection for delete to authenticated
  using (user_id = (select auth.uid()));

-- Un admin no juega: no tiene carpeta (como no tiene decks).
create or replace function public.collection_admin_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin_account(new.user_id) then
    raise exception 'Un admin no juega: no tiene carpeta de cartas';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger collection_admin_guard before insert or update on public.collection
  for each row execute function public.collection_admin_guard();

-- Pone las copias de una carta en tu carpeta (0 la quita). Devuelve la cantidad final.
create or replace function public.set_collection(p_card integer, p_kind text, p_quantity integer)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  perform public.require_active();
  if p_kind not in ('have', 'want') then raise exception 'Tipo de carpeta desconocido.'; end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 99 then
    raise exception 'Pon entre 0 y 99 copias.';
  end if;
  if not exists (select 1 from cards where id = p_card) then raise exception 'Esa carta no existe.'; end if;
  if p_quantity = 0 then
    delete from collection where user_id = me and card_id = p_card and kind = p_kind;
    return 0;
  end if;
  insert into collection (user_id, card_id, kind, quantity) values (me, p_card, p_kind, p_quantity)
  on conflict (user_id, card_id, kind) do update set quantity = excluded.quantity;
  return p_quantity;
end $$;

-- Jugadores visibles para quien llama: activos, no admin, no él y sin bloqueo entre ambos.
create or replace function public.collection_peers()
returns table (id uuid, alias text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.alias, p.avatar_url
  from profiles p
  where p.id <> (select auth.uid()) and p.role <> 'admin' and p.is_active
    and not public.is_blocked((select auth.uid()), p.id)
$$;

-- Quién tiene y quién busca una carta (RF-100, en su ficha).
create or replace function public.card_holders(p_card integer)
returns table (player_id uuid, alias text, avatar_url text, kind text, quantity smallint)
language sql stable security definer set search_path = public as $$
  select c.user_id, p.alias, p.avatar_url, c.kind, c.quantity
  from collection c join public.collection_peers() p on p.id = c.user_id
  where c.card_id = p_card
  order by c.kind, p.alias
$$;

-- Coincidencias (RF-100): 'they_have' = buscas una carta que otro tiene;
-- 'they_want' = otro busca una carta que tú tienes.
create or replace function public.collection_matches()
returns table (direction text, player_id uuid, alias text, avatar_url text, card_id integer,
               my_quantity smallint, their_quantity smallint)
language sql stable security definer set search_path = public as $$
  select 'they_have', p.id, p.alias, p.avatar_url, mine.card_id, mine.quantity, theirs.quantity
  from collection mine
  join collection theirs on theirs.card_id = mine.card_id and theirs.kind = 'have'
  join public.collection_peers() p on p.id = theirs.user_id
  where mine.user_id = (select auth.uid()) and mine.kind = 'want'
  union all
  select 'they_want', p.id, p.alias, p.avatar_url, mine.card_id, mine.quantity, theirs.quantity
  from collection mine
  join collection theirs on theirs.card_id = mine.card_id and theirs.kind = 'want'
  join public.collection_peers() p on p.id = theirs.user_id
  where mine.user_id = (select auth.uid()) and mine.kind = 'have'
$$;

-- Qué te falta de la versión actual de una receta: copias que pide (sumando zonas), las
-- que tienes y cuántos jugadores la tienen. Solo recetas que puedes ver.
create or replace function public.recipe_missing(p_recipe uuid)
returns table (card_id integer, needed integer, have integer, missing integer, holders integer)
language sql stable security definer set search_path = public as $$
  with r as (
    select id, version from recipes
    where id = p_recipe and (unpublished_at is null or author_id = (select auth.uid()))
  ),
  need as (
    select rc.card_id, sum(rc.quantity)::integer as needed
    from recipe_cards rc join r on r.id = rc.recipe_id and r.version = rc.version
    group by rc.card_id
  )
  select n.card_id, n.needed,
         coalesce(c.quantity, 0)::integer,
         greatest(n.needed - coalesce(c.quantity, 0), 0)::integer,
         (select count(*) from collection o join public.collection_peers() p on p.id = o.user_id
          where o.card_id = n.card_id and o.kind = 'have')::integer
  from need n
  left join collection c on c.user_id = (select auth.uid()) and c.card_id = n.card_id and c.kind = 'have'
  order by 4 desc, n.card_id
$$;

-- Añade a «Busco» lo que te falta de una receta (sin bajar lo que ya buscabas).
create or replace function public.want_recipe_missing(p_recipe uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  added integer;
begin
  perform public.require_active();
  insert into collection (user_id, card_id, kind, quantity)
  select auth.uid(), m.card_id, 'want', least(m.missing, 99) from public.recipe_missing(p_recipe) m where m.missing > 0
  on conflict (user_id, card_id, kind) do update set quantity = greatest(collection.quantity, excluded.quantity);
  get diagnostics added = row_count;
  return added;
end $$;

-- Cuántas cartas distintas tiene y busca un jugador, y cuántas coincidencias tiene contigo.
create or replace function public.player_collection_summary(p_player uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when p_player <> (select auth.uid()) and not exists (select 1 from public.collection_peers() where id = p_player)
      then jsonb_build_object('have', 0, 'want', 0, 'they_have', 0, 'they_want', 0)
    else jsonb_build_object(
      'have', (select count(*) from collection where user_id = p_player and kind = 'have'),
      'want', (select count(*) from collection where user_id = p_player and kind = 'want'),
      -- Cartas que tú buscas y él tiene, y las que él busca y tú tienes.
      'they_have', (select count(*) from collection mine join collection t on t.card_id = mine.card_id
                    where mine.user_id = (select auth.uid()) and mine.kind = 'want' and t.user_id = p_player and t.kind = 'have'
                      and p_player <> (select auth.uid())),
      'they_want', (select count(*) from collection mine join collection t on t.card_id = mine.card_id
                    where mine.user_id = (select auth.uid()) and mine.kind = 'have' and t.user_id = p_player and t.kind = 'want'
                      and p_player <> (select auth.uid())))
  end
$$;

revoke execute on function public.collection_admin_guard, public.set_collection, public.collection_peers,
  public.card_holders, public.collection_matches, public.recipe_missing, public.want_recipe_missing,
  public.player_collection_summary from public, anon;
revoke execute on function public.collection_admin_guard, public.collection_peers from authenticated;
grant execute on function public.set_collection, public.card_holders, public.collection_matches,
  public.recipe_missing, public.want_recipe_missing, public.player_collection_summary to authenticated;
