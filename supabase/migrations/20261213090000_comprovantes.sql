-- =============================================================================
-- Comprovantes de pagamento (opcional)
--   • lancamentos.comprovante_path: um arquivo por lançamento, sempre na pasta da casa
--     ({casa}/{uuid}.jpg|png|webp|pdf).
--   • Bucket privado "comprovantes": JPG, PNG, WebP ou PDF, até 4 MB (o app reduz a foto antes
--     de enviar; o limite fica abaixo dos 4,5 MB que a Vercel aceita por requisição).
--   • Só quem é membro da casa vê, envia e apaga os arquivos da pasta dela.
--   • Cota por casa: 100 MB, somada pelo tamanho real dos arquivos no Storage (não dá para burlar
--     informando um tamanho menor).
-- O app abre o arquivo por URL assinada de 60 segundos; o bucket não é público.
-- =============================================================================

-- 1) Caminho do comprovante no lançamento ---------------------------------------------------
alter table public.lancamentos add column comprovante_path text;
alter table public.lancamentos add constraint ck_comprovante_na_pasta_da_casa check (
  comprovante_path is null
  or (split_part(comprovante_path, '/', 1) = casa_id::text
      and comprovante_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
);
-- (lancamentos já tem select/insert/update/delete para authenticated: nada a conceder)

-- 2) Membro da casa dona da pasta (o nome da pasta vem do caminho: texto, pode vir estranho) ---
create or replace function public.fn_membro_da_pasta(p_pasta text) returns boolean
language sql stable set search_path to 'public', 'pg_temp' as $$
  select case when p_pasta ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then public.eh_membro(p_pasta::uuid) else false end
$$;
revoke execute on function public.fn_membro_da_pasta(text) from public, anon;
grant  execute on function public.fn_membro_da_pasta(text) to authenticated;

-- 3) Bucket privado --------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 4194304, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 4) Políticas do Storage: só membros da casa, só arquivos direto na pasta dela ---------------
create policy comprovantes_ler on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and public.fn_membro_da_pasta((storage.foldername(name))[1]));

create policy comprovantes_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and array_length(storage.foldername(name), 1) = 1
              and public.fn_membro_da_pasta((storage.foldername(name))[1]));

create policy comprovantes_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes' and public.fn_membro_da_pasta((storage.foldername(name))[1]));

-- 5) Ao anexar: o arquivo existe e a casa não passou da cota -----------------------------------
create or replace function public.tg_comprovante() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_total bigint;
begin
  if new.comprovante_path is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.comprovante_path is not distinct from old.comprovante_path then
      return new;
    end if;
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'comprovantes' and o.name = new.comprovante_path) then
    raise exception 'Comprovante não encontrado. Envie o arquivo de novo.' using errcode = 'P0001';
  end if;
  select coalesce(sum((o.metadata->>'size')::bigint), 0) into v_total
    from storage.objects o
   where o.bucket_id = 'comprovantes' and o.name like new.casa_id::text || '/%';
  if v_total > 100 * 1024 * 1024 then
    raise exception 'Limite de comprovantes da carteira atingido (100 MB). Exclua comprovantes antigos para anexar novos.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.tg_comprovante() from public, anon, authenticated;

create trigger tg_comprovante before insert or update of comprovante_path on public.lancamentos
  for each row execute function public.tg_comprovante();
