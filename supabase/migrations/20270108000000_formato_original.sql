-- RF-117: publicaciones con el formato original de la primera foto (de 4:5 a 1,91:1).
alter table public.posts drop constraint if exists posts_aspect_check;
alter table public.posts add constraint posts_aspect_check check (aspect in ('square', 'portrait', 'original'));
