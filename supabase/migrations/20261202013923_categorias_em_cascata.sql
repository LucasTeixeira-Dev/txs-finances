-- =============================================================================
-- TxS Finances • Excluir uma categoria principal leva junto as subcategorias
-- A ligação subcategoria → principal passa a ser "on delete cascade".
-- Continua tudo-ou-nada: se a principal ou qualquer subcategoria já foi usada
-- (lançamento, compra de cartão, recorrência, orçamento), a exclusão inteira é
-- recusada (23503) e nada é apagado. Nunca se perde histórico financeiro.
-- =============================================================================

alter table categorias drop constraint categorias_casa_id_pai_id_fkey;
alter table categorias add constraint categorias_casa_id_pai_id_fkey
  foreign key (casa_id, pai_id) references categorias (casa_id, id) on delete cascade;
