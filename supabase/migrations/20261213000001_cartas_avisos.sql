-- Atiende los avisos del advisor tras el catálogo de cartas:
-- set_updated_at quedó sin uso al recrear cards (y sin search_path fijo),
-- y pg_trgm no debe vivir en el esquema public expuesto por la API.
drop function if exists public.set_updated_at();
alter extension pg_trgm set schema extensions;
