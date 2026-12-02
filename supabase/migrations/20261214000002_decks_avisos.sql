-- Aviso del linter de Supabase: max_decks() no fijaba search_path.
alter function public.max_decks() set search_path = public;
