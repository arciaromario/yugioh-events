-- Bucket público para el APK de Android. Lo sube el workflow .github/workflows/android.yml
-- con la clave service_role (que se salta RLS); nadie más puede escribir en él.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('apps', 'apps', true, 52428800, array['application/vnd.android.package-archive', 'application/json'])
on conflict (id) do nothing;
