-- Imágenes de carta en WebP (RNF-13): la ruta /api/carta-imagen convierte cada imagen
-- de YGOPRODeck a WebP antes de guardarla, para gastar menos del Storage gratuito.
-- Las JPEG ya copiadas se quedan, pero la app deja de pedirlas.
update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'card-images';

drop policy if exists "imagen de carta: copiar" on storage.objects;
create policy "imagen de carta: copiar" on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images' and name ~ '^(small|big)/[0-9]{1,10}\.(webp|jpg)$');
