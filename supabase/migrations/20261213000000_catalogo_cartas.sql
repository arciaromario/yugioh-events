-- Catálogo de cartas (RF-45 a RF-48): copia local de YGOPRODeck con nombre y texto
-- en español de YAML Yugi. Sustituye a la caché por búsqueda de 20261212000000_cartas.sql:
-- aquella tabla solo guardaba lo que alguien había buscado, con ids aleatorios, y nada
-- la referencia todavía, así que se recrea con el passcode de la carta como clave.

drop table if exists public.cards cascade;
drop type if exists public.card_type;
drop type if exists public.monster_type;
drop type if exists public.attribute;
drop type if exists public.card_race;

-- ───────────────────────── Cartas ─────────────────────────
-- Solo escribe la sincronización (scripts/sync-cards.ts, con la clave secreta).
create table public.cards (
  id integer primary key,                     -- passcode oficial (el de YGOPRODeck)
  name text not null,                         -- nombre en inglés
  name_es text,                               -- nombre oficial en español (YAML Yugi)
  search_text text not null,                  -- nombres en minúsculas y sin acentos, para buscar
  kind text not null check (kind in ('monster', 'spell', 'trap')),
  frame_type text not null,                   -- effect, xyz, fusion_pendulum, spell…
  type_line text not null,                    -- «Effect Monster», «Quick-Play Spell»…
  is_extra boolean not null default false,    -- va al Extra Deck (Fusión, Sincronía, Xyz, Link)
  race text,                                  -- tipo de monstruo, o subtipo de mágica/trampa
  attribute text,                             -- DARK, LIGHT…
  level smallint,                             -- nivel, o rango si es Xyz
  link_rating smallint,
  link_markers text[],
  scale smallint,
  atk integer,
  def integer,
  archetype text,
  description text not null default '',
  description_es text,
  ban_tcg text check (ban_tcg in ('Forbidden', 'Limited', 'Semi-Limited')),
  tcg_date date,
  image_ids integer[] not null default '{}',  -- ilustraciones; la primera es la principal
  ygoprodeck_url text,                        -- ficha de la carta en YGOPRODeck
  updated_at timestamptz not null default now()
);

create index cards_search_trgm on public.cards using gin (search_text gin_trgm_ops);
create index cards_kind on public.cards (kind);
create index cards_archetype on public.cards (archetype) where archetype is not null;
create index cards_name on public.cards (name);

alter table public.cards enable row level security;
create policy "leer cartas" on public.cards for select to authenticated using (true);

-- ───────────────────────── Estado de la sincronización ─────────────────────────
create table public.card_sync (
  id smallint primary key default 1 check (id = 1),
  db_version text,                            -- versión que da checkDBVer.php
  synced_at timestamptz,
  card_count integer not null default 0,
  spanish_count integer not null default 0    -- cuántas tienen nombre en español
);
insert into public.card_sync (id) values (1);

alter table public.card_sync enable row level security;
create policy "leer sincronización" on public.card_sync for select to authenticated using (true);

-- ───────────────────────── Búsqueda ─────────────────────────
-- unaccent normaliza el texto buscado igual que search_text.
create extension if not exists unaccent with schema extensions;

-- Devuelve {total, cards: [...]}. Con texto, ordena por relevancia: nombre exacto,
-- empieza por, contiene y, por último, parecido (tolera erratas: «drak magician»).
create or replace function public.search_cards(
  p_query text default null,
  p_kind text default null,          -- monster | spell | trap
  p_frame text default null,         -- normal, effect, ritual, fusion, synchro, xyz, pendulum, link
  p_extra boolean default null,      -- true: solo Extra Deck; false: solo Main
  p_attribute text default null,
  p_race text default null,
  p_archetype text default null,
  p_level_min int default null,
  p_level_max int default null,
  p_link_min int default null,
  p_link_max int default null,
  p_atk_min int default null,
  p_atk_max int default null,
  p_def_min int default null,
  p_def_max int default null,
  p_ban text default null,           -- Forbidden | Limited | Semi-Limited | Unlimited
  p_sort text default 'relevance',   -- relevance | name | atk | def | level | new
  p_limit int default 30,
  p_offset int default 0
) returns jsonb
language sql stable
set search_path = public, extensions
as $$
  with q as (
    select nullif(trim(regexp_replace(
      lower(unaccent(coalesce(p_query, ''))), '[^a-z0-9]+', ' ', 'g')), '') as t
  ),
  hits as (
    select c.*,
      case
        when q.t is null then 0
        when c.search_text like '%|' || q.t || '|%' then 4
        when c.search_text like '%|' || q.t || '%' then 3
        when c.search_text like '% ' || q.t || '%' then 2
        when c.search_text like '%' || q.t || '%' then 1
        -- Parecido con el nombre inglés o el español, no con los dos juntos.
        else greatest(similarity(q.t, split_part(c.search_text, '|', 2)),
                      similarity(q.t, split_part(c.search_text, '|', 3))) - 1
      end as rank
    from public.cards c, q
    where (q.t is null or c.search_text like '%' || q.t || '%' or q.t <% c.search_text)
      and (p_kind is null or c.kind = p_kind)
      and (p_frame is null
        or (p_frame = 'pendulum' and c.frame_type like '%pendulum')
        or c.frame_type = p_frame or c.frame_type = p_frame || '_pendulum')
      and (p_extra is null or c.is_extra = p_extra)
      and (p_attribute is null or c.attribute = p_attribute)
      and (p_race is null or c.race = p_race)
      and (p_archetype is null or c.archetype = p_archetype)
      and (p_level_min is null or c.level >= p_level_min)
      and (p_level_max is null or c.level <= p_level_max)
      and (p_link_min is null or c.link_rating >= p_link_min)
      and (p_link_max is null or c.link_rating <= p_link_max)
      and (p_atk_min is null or c.atk >= p_atk_min)
      and (p_atk_max is null or c.atk <= p_atk_max)
      and (p_def_min is null or c.def >= p_def_min)
      and (p_def_max is null or c.def <= p_def_max)
      and (p_ban is null
        or (p_ban = 'Unlimited' and c.ban_tcg is null)
        or c.ban_tcg = p_ban)
  ),
  page as (
    select * from hits
    order by
      case when p_sort = 'relevance' then rank end desc nulls last,
      case when p_sort = 'atk' then atk end desc nulls last,
      case when p_sort = 'def' then def end desc nulls last,
      case when p_sort = 'level' then coalesce(level, link_rating) end desc nulls last,
      case when p_sort = 'new' then tcg_date end desc nulls last,
      case when p_sort = 'relevance' then length(coalesce(name_es, name)) end,
      -- Por el nombre que se muestra, sin signos: «¡¡¡Obliterar!!!» va con la O.
      coalesce(nullif(split_part(search_text, '|', 3), ''), split_part(search_text, '|', 2))
    limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from hits),
    'cards', coalesce((select jsonb_agg(to_jsonb(page) - 'rank' - 'search_text') from page), '[]'::jsonb)
  );
$$;

revoke execute on function public.search_cards from public, anon;
grant execute on function public.search_cards to authenticated;

-- Arquetipos y tipos presentes en el catálogo, para los filtros.
create or replace function public.card_facets()
returns jsonb
language sql stable
set search_path = public
as $$
  select jsonb_build_object(
    'archetypes', coalesce((select jsonb_agg(a order by a) from (select distinct archetype a from cards where archetype is not null) x), '[]'),
    'races', coalesce((select jsonb_agg(r order by r) from (select distinct race r from cards where kind = 'monster' and race is not null) x), '[]')
  );
$$;
revoke execute on function public.card_facets from public, anon;
grant execute on function public.card_facets to authenticated;

-- ───────────────────────── Imágenes re-hospedadas (RF-46) ─────────────────────────
-- La guía de YGOPRODeck prohíbe enlazar sus imágenes: la ruta /api/carta-imagen/<id> copia
-- cada una al bucket la primera vez que alguien la pide. Solo se aceptan rutas
-- small/<passcode>.jpg o big/<passcode>.jpg, y no se pueden reemplazar ni borrar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', true, 524288, array['image/jpeg'])
on conflict (id) do nothing;

create policy "imagen de carta: ver" on storage.objects for select to authenticated
  using (bucket_id = 'card-images');
create policy "imagen de carta: copiar" on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images' and name ~ '^(small|big)/[0-9]{1,10}\.jpg$');
