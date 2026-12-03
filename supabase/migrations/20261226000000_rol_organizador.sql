-- Rol Organizador (RF-58): juega y además crea y gestiona sus torneos.
-- Va en su propia migración porque un valor nuevo de un enum no se puede usar
-- en la misma transacción en la que se añade.
alter type public.user_role add value if not exists 'organizer' before 'admin';
