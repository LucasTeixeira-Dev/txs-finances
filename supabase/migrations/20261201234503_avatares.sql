-- =============================================================================
-- TxS Finances • Foto do perfil (avatar)
--   • perfis.avatar_path: caminho da foto no Storage, sempre dentro da pasta da própria pessoa.
--   • Bucket privado "avatares": só JPG, PNG ou WebP, até 2 MB (o app já envia 256×256 em WebP).
--   • Cada pessoa envia, troca e apaga só a própria pasta ({id}/arquivo).
--   • Vê a foto só quem divide alguma carteira com a pessoa (e ela mesma).
-- O app lê a foto por URL assinada de curta duração; o bucket não é público.
-- =============================================================================

-- 1) Caminho da foto no perfil ------------------------------------------------------------
alter table perfis add column avatar_path text;
alter table perfis add constraint perfis_avatar_na_propria_pasta
  check (avatar_path is null or (split_part(avatar_path, '/', 1) = id::text
         and avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'));
-- A política alterar_proprio_perfil já limita o UPDATE à própria linha.
grant update (avatar_path) on perfis to authenticated;

-- 2) Quem divide carteira com quem --------------------------------------------------------
-- security invoker: o RLS de membros já mostra só as carteiras de quem pergunta.
-- Recebe texto porque vem do nome da pasta no Storage (evita erro de conversão em nome estranho).
create or replace function fn_compartilha_carteira(p_usuario text) returns boolean
language sql stable set search_path = public as $$
  select p_usuario = (select auth.uid())::text
      or exists (select 1 from membros m1 join membros m2 on m1.casa_id = m2.casa_id
                 where m1.usuario_id = (select auth.uid()) and m2.usuario_id::text = p_usuario)
$$;
revoke execute on function fn_compartilha_carteira(text) from public, anon;
grant  execute on function fn_compartilha_carteira(text) to authenticated;

-- 3) Bucket privado ----------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 4) Políticas do Storage ------------------------------------------------------------------
create policy avatares_ler on storage.objects for select to authenticated
  using (bucket_id = 'avatares' and public.fn_compartilha_carteira((storage.foldername(name))[1]));

create policy avatares_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatares_trocar on storage.objects for update to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatares_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
