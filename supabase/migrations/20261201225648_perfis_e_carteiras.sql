-- =============================================================================
-- TxS Finances • Perfis e carteiras
--   1) O perfil nasce com o nome digitado no cadastro (metadado "nome"), não com o começo do e-mail.
--   2) Nome do perfil com tamanho limitado.
--   3) Papel deixa de ser fixo: só o admin da carteira promove ou rebaixa (fn_definir_papel).
--      A cor continua fixa.
--   4) A carteira nunca fica sem admin (rebaixando ou removendo o último).
-- Na tela, "casa" passa a se chamar "carteira"; no banco a tabela continua "casas".
-- Uma pessoa já podia participar de várias carteiras (PK de membros = casa_id, usuario_id).
-- =============================================================================

-- 1) Nome do cadastro -----------------------------------------------------------------
create or replace function fn_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, nome)
  values (new.id, coalesce(
    nullif(left(btrim(new.raw_user_meta_data ->> 'nome'), 80), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'Usuário'))
  on conflict (id) do nothing;
  return new;
end $$;

-- 2) Tamanho do nome ------------------------------------------------------------------
alter table perfis add constraint perfis_nome_tamanho check (char_length(btrim(nome)) between 1 and 80);

-- 3) Papel: só o admin muda -----------------------------------------------------------
-- O UPDATE direto em membros continua revogado; a mudança passa só por esta função.
create or replace function fn_definir_papel(p_casa uuid, p_usuario uuid, p_papel papel_membro) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin(p_casa) then
    raise exception 'Apenas admin pode mudar o papel dos membros';
  end if;
  update membros set papel = p_papel where casa_id = p_casa and usuario_id = p_usuario;
  if not found then
    raise exception 'Membro não encontrado nesta carteira';
  end if;
end $$;
revoke execute on function fn_definir_papel(uuid, uuid, papel_membro) from public, anon;
grant  execute on function fn_definir_papel(uuid, uuid, papel_membro) to authenticated;

-- 4) Pelo menos um admin --------------------------------------------------------------
-- Exceções: a carteira inteira sendo apagada, ou a conta da pessoa sendo excluída (cascata).
create or replace function tg_membros_um_admin() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.papel = 'admin'
     and (tg_op = 'DELETE' or new.papel <> 'admin')
     and exists (select 1 from casas where id = old.casa_id)
     and exists (select 1 from perfis where id = old.usuario_id)
     and not exists (select 1 from membros
                     where casa_id = old.casa_id and papel = 'admin' and usuario_id <> old.usuario_id) then
    raise exception 'A carteira precisa de pelo menos um admin';
  end if;
  return coalesce(new, old);
end $$;

create trigger membros_um_admin
  before update of papel or delete on membros
  for each row execute function tg_membros_um_admin();
