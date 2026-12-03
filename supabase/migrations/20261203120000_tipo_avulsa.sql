-- =============================================================================
-- TxS Finances • Contas a pagar e a receber (1/2): o tipo "avulsa"
-- Fixa: se repete com o mesmo valor. Variável: se repete, o valor muda. Avulsa: acontece uma vez só,
-- com valor e data, e ganha o Pagar/Receber e o aviso de vencimento.
-- Fica sozinho neste arquivo: o Postgres só deixa usar um valor novo de enum depois que o comando
-- que o criou terminou. Rode este arquivo antes do 2/2, em execuções separadas.
-- =============================================================================
alter type natureza_recorrencia add value if not exists 'avulsa';
