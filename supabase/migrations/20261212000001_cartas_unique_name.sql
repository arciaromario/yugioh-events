-- Yu-Gi-Oh Events: constraint única en nombre de carta para upsert de caché.

alter table public.cards add constraint cards_name_unique unique (name);