-- Avisos dentro de la app (RF-11): al cancelar un torneo se avisa a sus inscritos.
-- La tabla sirve también para avisos futuros (empieza una ronda, tu rival reportó…).

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,                                   -- p. ej. 'tournament_cancelled'
  tournament_id uuid references public.tournaments (id) on delete cascade,
  title text not null,
  body text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_recent on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

-- Cada usuario ve y marca como leídos solo sus avisos. Nadie los crea desde la app:
-- los crean las funciones del servidor.
create policy "ver mis avisos" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "marcar mis avisos" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Cancelar un torneo: igual que antes, y además avisa a los inscritos y a la lista de espera.
create or replace function public.cancel_tournament(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t tournaments;
begin
  perform public.require_admin();
  update tournaments set status = 'cancelled'
    where id = p_tournament and status in ('draft', 'published', 'registration_closed')
    returning * into t;
  if not found then raise exception 'Solo se puede cancelar un torneo que no ha empezado'; end if;

  insert into notifications (user_id, kind, tournament_id, title, body)
  select r.player_id, 'tournament_cancelled', t.id, 'Torneo cancelado',
         format('«%s» se ha cancelado. Tu puesto queda liberado y no hace falta que vayas.', t.name)
  from registrations r
  where r.tournament_id = t.id and r.status in ('confirmed', 'waitlist');
end $$;
