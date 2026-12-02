-- =============================================================================
-- TxS Finances • Excluir carteira (Configurações → Membros, só admin)
-- Apaga a carteira e tudo dela (as tabelas filhas têm on delete cascade) e também o
-- histórico de alterações da carteira (audit_log não tem chave estrangeira).
-- Proteções: só admin; e o nome digitado precisa ser igual ao da carteira.
-- As contas das pessoas (perfis, login, foto) continuam: só deixam de participar desta carteira.
-- =============================================================================
create or replace function fn_excluir_casa(p_casa uuid, p_nome text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_nome text;
begin
  if not eh_admin(p_casa) then
    raise exception 'Só um admin da carteira pode excluí-la.';
  end if;
  select nome into v_nome from casas where id = p_casa;
  if v_nome is null or btrim(coalesce(p_nome, '')) <> btrim(v_nome) then
    raise exception 'Digite o nome da carteira exatamente como aparece para confirmar.';
  end if;

  delete from casas where id = p_casa;             -- cascata: membros, contas, lançamentos, cartões...
  delete from audit_log where casa_id = p_casa;    -- inclusive o que a própria exclusão registrou
end $$;
revoke execute on function fn_excluir_casa(uuid, text) from public, anon;
grant  execute on function fn_excluir_casa(uuid, text) to authenticated;
