-- Tiempo real (RNF-05): los avisos también se emiten, para que la campana se actualice
-- sola. Realtime aplica la RLS: cada usuario solo recibe los suyos.
alter publication supabase_realtime add table public.notifications;
