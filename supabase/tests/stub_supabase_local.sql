-- Stub mínimo do ambiente Supabase, só para testar a migration localmente.
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
-- Como no Supabase atual: os papéis usam o schema, mas as tabelas NÃO nascem com permissão.
-- Cada migration dá o GRANT explícito (veja 20261130215308_permissoes.sql).
grant usage on schema public to authenticated, anon;
-- Igual ao padrão do Supabase: tabelas novas já nascem com references/trigger/truncate para os papéis da API
-- (a migration privilegios_minimos retira; assim o teste local prova a retirada)
alter default privileges in schema public grant references, trigger, truncate on tables to anon, authenticated;

-- Storage: só o necessário para testar as políticas do bucket de avatares.
-- foldername() igual à do Supabase: as pastas do caminho, sem o nome do arquivo.
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner uuid,
  metadata jsonb);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language plpgsql immutable as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end $$;
grant usage on schema storage to authenticated, anon;
grant select on storage.buckets to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
