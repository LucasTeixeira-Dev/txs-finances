-- TxS Finances • Migration 0005 • Regras dos cadastros (etapa 2) e ajustes do Performance Advisor
--
-- 1) Subcategorias: no máximo 1 nível, mesmo tipo da categoria-pai, nunca pai de si mesma.
-- 2) Cartão: fechamento e vencimento não mudam depois que o cartão tem compras
--    (as faturas já calculadas usaram os dias antigos; o caminho é criar um cartão novo).
-- 3) Políticas de perfis com (select auth.uid()): avaliado uma vez por consulta, não por linha.
-- 4) Índices cobrindo as FKs compostas (casa_id, x) apontadas pelo Advisor.
--
-- As mensagens usam errcode P0001 (raise_exception): o app mostra o texto direto para o usuário.

-- 1) Subcategorias ------------------------------------------------------------------
create or replace function tg_categoria_hierarquia() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_pai categorias%rowtype;
begin
  if new.pai_id is not null then
    if new.pai_id = new.id then
      raise exception 'Uma categoria não pode ser subcategoria dela mesma.';
    end if;
    select * into v_pai from categorias where casa_id = new.casa_id and id = new.pai_id;
    if v_pai.pai_id is not null then
      raise exception 'Escolha uma categoria principal: subcategoria não pode ter subcategoria.';
    end if;
    if v_pai.tipo <> new.tipo then
      raise exception 'A subcategoria precisa ser do mesmo tipo (receita ou despesa) da categoria principal.';
    end if;
    if exists (select 1 from categorias where pai_id = new.id) then
      raise exception 'Esta categoria tem subcategorias, então não pode virar subcategoria.';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.tipo <> old.tipo
     and exists (select 1 from categorias where pai_id = new.id and tipo <> new.tipo) then
    raise exception 'Mude também o tipo das subcategorias antes de mudar o tipo desta categoria.';
  end if;
  return new;
end $$;
create trigger categoria_hierarquia before insert or update of pai_id, tipo on categorias
  for each row execute function tg_categoria_hierarquia();

-- 2) Dias do cartão -------------------------------------------------------------------
create or replace function tg_cartao_dias() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if (new.dia_fechamento <> old.dia_fechamento or new.dia_vencimento <> old.dia_vencimento)
     and exists (select 1 from compras_cartao where casa_id = new.casa_id and cartao_id = new.id) then
    raise exception 'Este cartão já tem compras: fechamento e vencimento não podem mudar. Cadastre um cartão novo.';
  end if;
  return new;
end $$;
create trigger cartao_dias before update of dia_fechamento, dia_vencimento on cartoes
  for each row execute function tg_cartao_dias();

-- Triggers: ninguém chama direto (o trigger dispara sem precisar de EXECUTE)
revoke execute on function tg_categoria_hierarquia(), tg_cartao_dias() from public, anon, authenticated;

-- 3) Políticas de perfis ----------------------------------------------------------------
drop policy ler_perfis on perfis;
create policy ler_perfis on perfis for select to authenticated using (
  id = (select auth.uid()) or exists (
    select 1 from membros m1 join membros m2 on m1.casa_id = m2.casa_id
    where m1.usuario_id = (select auth.uid()) and m2.usuario_id = perfis.id)
);
drop policy alterar_proprio_perfil on perfis;
create policy alterar_proprio_perfil on perfis for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 4) Índices das FKs ---------------------------------------------------------------------
-- (as FKs só de casa_id ficam cobertas pelos índices que começam por casa_id)
create index ix_cartoes_conta_pagamento      on cartoes (casa_id, conta_pagamento_id);
create index ix_cartoes_titular              on cartoes (casa_id, titular_id);
create index ix_categorias_pai               on categorias (casa_id, pai_id);
create index ix_compras_cartao_cartao        on compras_cartao (casa_id, cartao_id);
create index ix_compras_cartao_categoria     on compras_cartao (casa_id, categoria_id);
create index ix_compras_cartao_recorrencia   on compras_cartao (casa_id, recorrencia_id);
create index ix_compras_cartao_responsavel   on compras_cartao (casa_id, responsavel_id);
create index ix_compras_cartao_registrado    on compras_cartao (registrado_por);
create index ix_contas_titular               on contas (casa_id, titular_id);
create index ix_faturas_cartao               on faturas (casa_id, cartao_id);
create index ix_lancamentos_categoria        on lancamentos (casa_id, categoria_id);
create index ix_lancamentos_conta_destino    on lancamentos (casa_id, conta_destino_id);
create index ix_lancamentos_conta_origem     on lancamentos (casa_id, conta_origem_id);
create index ix_lancamentos_divida           on lancamentos (casa_id, divida_id);
create index ix_lancamentos_fatura           on lancamentos (casa_id, fatura_id);
create index ix_lancamentos_meta             on lancamentos (casa_id, meta_id);
create index ix_lancamentos_recorrencia      on lancamentos (casa_id, recorrencia_id);
create index ix_lancamentos_registrado       on lancamentos (registrado_por);
create index ix_metas_conta                  on metas (casa_id, conta_id);
create index ix_movimentos_divida_divida     on movimentos_divida (casa_id, divida_id);
create index ix_orcamento_itens_categoria    on orcamento_itens (casa_id, categoria_id);
create index ix_orcamento_itens_divida       on orcamento_itens (casa_id, divida_id);
create index ix_orcamento_itens_membro       on orcamento_itens (casa_id, membro_id);
create index ix_orcamento_itens_meta         on orcamento_itens (casa_id, meta_id);
create index ix_parcelas_cartao_compra       on parcelas_cartao (casa_id, compra_id);
create index ix_parcelas_cartao_fatura       on parcelas_cartao (casa_id, fatura_id);
create index ix_recorrencias_cartao          on recorrencias (casa_id, cartao_id);
create index ix_recorrencias_categoria       on recorrencias (casa_id, categoria_id);
create index ix_recorrencias_conta           on recorrencias (casa_id, conta_id);
create index ix_recorrencias_responsavel     on recorrencias (casa_id, responsavel_id);
