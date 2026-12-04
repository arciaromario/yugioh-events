-- Recetas de decks (RF-86 a RF-90 y RF-92 de docs/extension-jugador.html).
--
-- Un jugador publica uno de sus decks como receta: título, guía, arquetipo, etiquetas y
-- una copia congelada de las cartas (recipe_cards). Volver a publicar el mismo deck con
-- cartas distintas crea la versión 2, 3…; las versiones anteriores se conservan para ver
-- qué entró y qué salió. El autor puede despublicarla; los decks que otros copiaron son
-- suyos y no se tocan. Copiar crea un deck del jugador (o sustituye uno, si ya tiene 3)
-- que recuerda de qué receta y versión salió.
--
-- La legalidad de una receta se calcula al leer con la banlist actual, como la de los
-- decks. Si un cambio de banlist deja ilegal una receta publicada, se avisa al autor
-- (aviso recipe_illegal, catálogo en docs/notificaciones.html).

-- ───────────────────────── Tablas ─────────────────────────
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  -- Deck del que sale. Si el autor lo borra, la receta sigue (ya no se puede versionar).
  deck_id uuid references public.decks (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 60),
  guide text check (char_length(guide) <= 4000),
  archetype text check (char_length(btrim(archetype)) between 1 and 60),
  tags text[] not null default '{}' check (
    tags <@ array['económico', 'competitivo', 'casual', 'principiantes', 'divertido', 'anti-meta']::text[]
    and cardinality(tags) <= 4),
  cover_card_id integer references public.cards (id) on delete set null,
  version integer not null default 1 check (version >= 1),
  published_at timestamptz not null default now(),
  -- Fecha de la última versión publicada (orden «más nuevas»).
  updated_at timestamptz not null default now(),
  unpublished_at timestamptz,
  copies integer not null default 0 check (copies >= 0)
);
create unique index recipes_deck on public.recipes (deck_id) where deck_id is not null;
create index recipes_author on public.recipes (author_id);
create index recipes_listed on public.recipes (updated_at desc) where unpublished_at is null;

create table public.recipe_versions (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  version integer not null check (version >= 1),
  created_at timestamptz not null default now(),
  primary key (recipe_id, version)
);

create table public.recipe_cards (
  recipe_id uuid not null,
  version integer not null,
  card_id integer not null references public.cards (id),  -- la sincronización nunca borra cartas
  zone text not null check (zone in ('main', 'extra', 'side')),
  quantity smallint not null check (quantity between 1 and 3),
  primary key (recipe_id, version, card_id, zone),
  foreign key (recipe_id, version) references public.recipe_versions (recipe_id, version) on delete cascade
);
create index recipe_cards_card on public.recipe_cards (card_id);

create table public.recipe_likes (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);
create index recipe_likes_user on public.recipe_likes (user_id);

create table public.recipe_favorites (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);
create index recipe_favorites_user on public.recipe_favorites (user_id);

-- El deck recuerda de qué receta y versión se copió (RF-89).
alter table public.decks
  add column forked_from_recipe uuid references public.recipes (id) on delete set null,
  add column forked_version integer;

-- ───────────────────────── Permisos ─────────────────────────
-- Las publicadas las ve cualquiera con sesión; las despublicadas, su autor y los admins.
-- Se escriben solo con las RPC de abajo.
alter table public.recipes enable row level security;
create policy "ver recetas" on public.recipes for select to authenticated
  using (unpublished_at is null or author_id = (select auth.uid()) or public.is_admin());

alter table public.recipe_versions enable row level security;
create policy "ver versiones de recetas" on public.recipe_versions for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));

alter table public.recipe_cards enable row level security;
create policy "ver cartas de recetas" on public.recipe_cards for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));

-- Los «Me gusta» se cuentan en público; cada uno pone y quita el suyo, nunca en una
-- receta propia ni en una despublicada.
alter table public.recipe_likes enable row level security;
create policy "ver me gusta" on public.recipe_likes for select to authenticated using (true);
create policy "dar me gusta" on public.recipe_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.recipes r where r.id = recipe_id and r.unpublished_at is null and r.author_id <> (select auth.uid())));
create policy "quitar me gusta" on public.recipe_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- Los favoritos son privados.
alter table public.recipe_favorites enable row level security;
create policy "ver mis favoritas" on public.recipe_favorites for select to authenticated
  using (user_id = (select auth.uid()));
create policy "guardar favorita" on public.recipe_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.recipes r where r.id = recipe_id));
create policy "quitar favorita" on public.recipe_favorites for delete to authenticated
  using (user_id = (select auth.uid()));

-- ───────────────────────── Legalidad ─────────────────────────
-- Igual que deck_legality(), sobre una versión de la receta y la banlist actual.
create or replace function public.recipe_legality(p_recipe uuid, p_version integer)
returns jsonb
language sql stable set search_path = public as $$
  with counts as (
    select
      coalesce(sum(quantity) filter (where zone = 'main'), 0)::integer as main,
      coalesce(sum(quantity) filter (where zone = 'extra'), 0)::integer as extra,
      coalesce(sum(quantity) filter (where zone = 'side'), 0)::integer as side
    from recipe_cards where recipe_id = p_recipe and version = p_version
  ),
  per_card as (
    select coalesce(c.name_es, c.name) as name, c.ban_tcg, sum(rc.quantity)::integer as copies
    from recipe_cards rc join cards c on c.id = rc.card_id
    where rc.recipe_id = p_recipe and rc.version = p_version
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

-- Lista de recetas con autor, portada, legalidad de la versión actual, votos y si son
-- favoritas o tienen «Me gusta» de quien mira.
create or replace view public.recipe_summaries with (security_invoker = true) as
select r.id, r.author_id, p.alias as author_alias, p.avatar_url as author_avatar,
       r.deck_id, r.title, r.archetype, r.tags, r.cover_card_id,
       coalesce(cv.image_ids[1], r.cover_card_id) as cover_image_id,
       r.version, r.published_at, r.updated_at, r.unpublished_at, r.copies,
       l.legality, (l.legality ->> 'legal')::boolean as legal,
       (select count(*) from public.recipe_likes k where k.recipe_id = r.id)::integer as likes,
       exists (select 1 from public.recipe_likes k where k.recipe_id = r.id and k.user_id = (select auth.uid())) as liked,
       exists (select 1 from public.recipe_favorites f where f.recipe_id = r.id and f.user_id = (select auth.uid())) as favorite
from public.recipes r
join public.profiles p on p.id = r.author_id
left join public.cards cv on cv.id = r.cover_card_id
cross join lateral (select public.recipe_legality(r.id, r.version) as legality) l;

-- Recetas cuya versión actual lleva una carta («recetas con Ash Blossom», RF-87).
create or replace function public.recipes_with_card(p_card integer)
returns setof uuid
language sql stable set search_path = public as $$
  select distinct r.id from recipes r
  join recipe_cards rc on rc.recipe_id = r.id and rc.version = r.version
  where rc.card_id = p_card
$$;

-- ───────────────────────── Publicar (RF-86) ─────────────────────────
create or replace function public.publish_recipe(
  p_deck uuid, p_title text, p_guide text default null, p_archetype text default null, p_tags text[] default '{}')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  d decks;
  r recipes;
  sizes jsonb;
  t text := btrim(coalesce(p_title, ''));
  g text := nullif(btrim(coalesce(p_guide, '')), '');
  a text := nullif(btrim(coalesce(p_archetype, '')), '');
  tg text[] := coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_tags, '{}')) x), '{}');
  changed boolean;
begin
  perform public.require_active();
  select * into d from decks where id = p_deck for update;
  if not found or d.owner_id <> me then raise exception 'Ese deck no es tuyo.' using errcode = '42501'; end if;
  if char_length(t) not between 3 and 60 then raise exception 'El título tiene que tener entre 3 y 60 caracteres.'; end if;
  if char_length(g) > 4000 then raise exception 'La guía admite como máximo 4.000 caracteres.'; end if;
  if char_length(a) > 60 then raise exception 'El arquetipo admite como máximo 60 caracteres.'; end if;
  if not tg <@ array['económico', 'competitivo', 'casual', 'principiantes', 'divertido', 'anti-meta']::text[] then
    raise exception 'Alguna etiqueta no es válida.';
  end if;
  if cardinality(tg) > 4 then raise exception 'Como máximo 4 etiquetas.'; end if;

  -- Una receta tiene que ser un deck que se pueda jugar: tamaños correctos. La banlist
  -- cambia con el tiempo, así que se muestra al leer y no impide publicar.
  sizes := public.deck_legality(p_deck);
  if (sizes ->> 'main')::int not between 40 and 60 or (sizes ->> 'extra')::int > 15 or (sizes ->> 'side')::int > 15 then
    raise exception 'Para publicarlo, el deck necesita entre 40 y 60 cartas en el Main y como mucho 15 en el Extra y 15 en el Side.';
  end if;

  select * into r from recipes where deck_id = p_deck for update;
  if not found then
    insert into recipes (author_id, deck_id, title, guide, archetype, tags, cover_card_id)
    values (me, p_deck, t, g, a, tg, d.cover_card_id)
    returning * into r;
    insert into recipe_versions (recipe_id, version) values (r.id, 1);
    insert into recipe_cards (recipe_id, version, card_id, zone, quantity)
    select r.id, 1, card_id, zone, quantity from deck_cards where deck_id = p_deck;
    return r.id;
  end if;

  -- ¿Cambiaron las cartas respecto a la versión actual?
  changed := exists (
    (select card_id, zone, quantity from deck_cards where deck_id = p_deck
     except select card_id, zone, quantity from recipe_cards where recipe_id = r.id and version = r.version)
    union all
    (select card_id, zone, quantity from recipe_cards where recipe_id = r.id and version = r.version
     except select card_id, zone, quantity from deck_cards where deck_id = p_deck));

  if changed then
    insert into recipe_versions (recipe_id, version) values (r.id, r.version + 1);
    insert into recipe_cards (recipe_id, version, card_id, zone, quantity)
    select r.id, r.version + 1, card_id, zone, quantity from deck_cards where deck_id = p_deck;
  end if;
  update recipes set title = t, guide = g, archetype = a, tags = tg, cover_card_id = d.cover_card_id,
    version = case when changed then r.version + 1 else r.version end,
    updated_at = case when changed or r.unpublished_at is not null then now() else r.updated_at end,
    unpublished_at = null
  where id = r.id;
  return r.id;
end $$;

-- Despublicar o volver a publicar (también una receta cuyo deck ya no existe).
create or replace function public.set_recipe_published(p_recipe uuid, p_published boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_active();
  update recipes set unpublished_at = case when p_published then null else coalesce(unpublished_at, now()) end
  where id = p_recipe and author_id = auth.uid();
  if not found then raise exception 'Esa receta no es tuya.' using errcode = '42501'; end if;
end $$;

-- ───────────────────────── Copiar (RF-89) ─────────────────────────
-- Copia una versión (por defecto la actual) a un deck nuevo, o sustituye el contenido de
-- uno propio si ya tienes el máximo. Devuelve el deck. La copia del autor no cuenta.
create or replace function public.copy_recipe(p_recipe uuid, p_version integer default null, p_replace_deck uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r recipes;
  v integer;
  did uuid;
begin
  perform public.require_active();
  select * into r from recipes where id = p_recipe for update;
  if not found or (r.unpublished_at is not null and r.author_id <> me) then raise exception 'Receta no encontrada.'; end if;
  v := coalesce(p_version, r.version);
  if not exists (select 1 from recipe_versions where recipe_id = r.id and version = v) then
    raise exception 'Esa versión de la receta no existe.';
  end if;

  if p_replace_deck is null then
    insert into decks (owner_id, name, description, cover_card_id, forked_from_recipe, forked_version)
    values (me, left(r.title, 40), null, r.cover_card_id, r.id, v)
    returning id into did;
  else
    update decks set name = left(r.title, 40), description = null, cover_card_id = r.cover_card_id,
      forked_from_recipe = r.id, forked_version = v
    where id = p_replace_deck and owner_id = me
    returning id into did;
    if did is null then raise exception 'Ese deck no es tuyo.' using errcode = '42501'; end if;
    delete from deck_cards where deck_id = did;
  end if;

  insert into deck_cards (deck_id, card_id, zone, quantity)
  select did, card_id, zone, quantity from recipe_cards where recipe_id = r.id and version = v;
  if me <> r.author_id then update recipes set copies = copies + 1 where id = r.id; end if;
  return did;
end $$;

-- ───────────────────────── Aviso de banlist (RF-88) ─────────────────────────
-- Si un cambio de banlist deja ilegal una receta publicada que lleva esa carta, se avisa
-- al autor (una vez mientras no lo lea). Nunca rompe la sincronización del catálogo.
create or replace function public.notify_recipe_banlist()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in
    select x.id, x.author_id, x.title, l.legality
    from recipes x
    cross join lateral (select public.recipe_legality(x.id, x.version) as legality) l
    where x.unpublished_at is null
      and exists (select 1 from recipe_cards rc where rc.recipe_id = x.id and rc.version = x.version and rc.card_id = new.id)
      and not (l.legality ->> 'legal')::boolean
  loop
    if not exists (select 1 from notifications n where n.user_id = r.author_id and n.kind = 'recipe_illegal'
                   and n.url = '/recetas/' || r.id and n.read_at is null) then
      insert into notifications (user_id, kind, title, body, url)
      values (r.author_id, 'recipe_illegal', 'Tu receta ya no es legal',
              format('«%s»: %s. Actualiza el deck y vuelve a publicarla.', r.title, r.legality -> 'reasons' ->> 0),
              '/recetas/' || r.id);
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'notify_recipe_banlist: %', sqlerrm;
  return null;
end $$;

create trigger cards_recipe_banlist
  after update of ban_tcg on public.cards
  for each row when (old.ban_tcg is distinct from new.ban_tcg)
  execute function public.notify_recipe_banlist();

-- ───────────────────────── Funciones ─────────────────────────
revoke execute on function public.recipe_legality, public.recipes_with_card, public.publish_recipe,
  public.set_recipe_published, public.copy_recipe, public.notify_recipe_banlist from public, anon;
revoke execute on function public.notify_recipe_banlist from authenticated;
grant execute on function public.recipe_legality, public.recipes_with_card, public.publish_recipe,
  public.set_recipe_published, public.copy_recipe to authenticated;
