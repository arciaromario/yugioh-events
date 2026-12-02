-- Yu-Gi-Oh Events: tabla de cartas para buscador y decks.
-- Extensión: cartas y decks (fase post-MVP).

-- Extensión para búsqueda trigram (similaridad de texto)
create extension if not exists pg_trgm;

-- ───────────────────────── Tipos ─────────────────────────
create type public.card_type as enum
  ('monster', 'spell', 'trap');
create type public.monster_type as enum
  ('normal', 'effect', 'ritual', 'fusion', 'synchro', 'xyz', 'pendulum', 'link');
create type public.attribute as enum
  ('dark', 'earth', 'fire', 'light', 'water', 'wind', 'divine');
create type public.card_race as enum
  ('warrior', 'spellcaster', 'fairy', 'fiend', 'zombie', 'machine', 'dragon',
   'beast', 'beast-warrior', 'winged-beast', 'plant', 'insect', 'thunder',
   'dinosaur', 'fish', 'sea-serpent', 'reptile', 'psychic', 'wyrm', 'cyberse',
   'creator-god');

-- ───────────────────────── Cartas ─────────────────────────
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_normalized text not null,              -- minúsculas, sin acentos, para búsqueda
  card_type public.card_type not null,
  monster_type public.monster_type,           -- solo si card_type = 'monster'
  attribute public.attribute,                 -- solo monstruos
  level smallint,                             -- monstruos normales/efecto/ritual/pendulum (1-12)
  rank smallint,                              -- xyz (1-12)
  link_rating smallint,                       -- link (1-8)
  pendulum_scale smallint,                    -- péndulo (1-13)
  atk int,                                    -- monstruos
  def int,                                    -- monstruos
  race public.card_race,                      -- tipo de monstruo (guerrero, mago, dragón...)
  archetype text,                             -- arquetipo (ej. "Blue-Eyes", "Dark Magician")
  description text,                           -- texto de la carta
  set_code text,                              -- código de la expansión (ej. "LOB-001")
  rarity text,                                -- rareza
  image_url text,                             -- URL de la imagen (YGOPRODeck u otra)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cards_name_trgm on public.cards using gin (name_normalized gin_trgm_ops);
create index cards_archetype on public.cards (archetype) where archetype is not null;
create index cards_type on public.cards (card_type);
create index cards_race on public.cards (race) where race is not null;
create index cards_attribute on public.cards (attribute) where attribute is not null;
create index cards_level on public.cards (level) where level is not null;
create index cards_rank on public.cards (rank) where rank is not null;

-- Función para actualizar updated_at automáticamente
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger cards_updated_at
  before update on public.cards
  for each row execute function public.set_updated_at();

-- ───────────────────────── RLS ─────────────────────────
alter table public.cards enable row level security;

-- Lectura: cualquier usuario autenticado (grupo de amigos)
create policy "leer cartas" on public.cards
  for select to authenticated using (true);

-- Escritura: solo admins (para cargar/actualizar la base de cartas)
create policy "admin cartas" on public.cards
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());