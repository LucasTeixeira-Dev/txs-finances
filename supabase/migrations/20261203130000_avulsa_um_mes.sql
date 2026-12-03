-- =============================================================================
-- TxS Finances • Avulsa vale um mês só, de verdade
-- A regra da migration pagar_e_receber (fim_mes = inicio_mes) deixava passar uma avulsa SEM fim_mes:
-- no CHECK, uma comparação com vazio (null) não reprova. Agora o fim precisa existir e ser igual ao início.
-- O app sempre grava o fim da avulsa; nenhum dado existente muda (conferido: nenhuma avulsa fora da regra).
-- =============================================================================
alter table recorrencias drop constraint ck_recorrencia_avulsa;
alter table recorrencias add constraint ck_recorrencia_avulsa
  check (natureza <> 'avulsa' or fim_mes is not distinct from inicio_mes);
