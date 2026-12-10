-- =============================================================================
-- TxS Finances • Cenário de teste da migration 0001 (v0.5)
-- Rodar após a migration (local: depois de supabase_stub.sql).
-- Cada ok() falha com erro se o valor calculado não bater com o conferido à mão.
-- "Hoje" fixado em 15/12/2026; mês testado: dez/2026.
-- =============================================================================
\set ON_ERROR_STOP on
\set QUIET on

create or replace function public.ok(p_rotulo text, p_obtido anyelement, p_esperado anyelement) returns text
language plpgsql as $$
begin
  if p_obtido is distinct from p_esperado then
    raise exception 'FALHOU: % → obtido %, esperado %', p_rotulo, p_obtido, p_esperado;
  end if;
  return 'ok  ' || p_rotulo;
end $$;

insert into auth.users values
 ('11111111-1111-1111-1111-111111111111', 'leo@exemplo.com'),
 ('22222222-2222-2222-2222-222222222222', 'ana@exemplo.com'),
 ('33333333-3333-3333-3333-333333333333', 'intruso@exemplo.com');

set role authenticated;
set app.hoje = '2026-12-15';
\set L '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null

-- ---------------------------------------------------------------- cadastro inicial
select fn_criar_casa('Casa de teste', '#2563EB') as casa \gset
select fn_adicionar_membro(:'casa', 'ana@exemplo.com', '#DB2777') \g /dev/null
select ok('nada semeado', (select count(*) from categorias), 0::bigint);

insert into contas (casa_id, nome, tipo, saldo_inicial, data_saldo_inicial) values (:'casa', 'Conjunta', 'corrente', 2000, '2026-11-30') returning id as cj \gset
insert into contas (casa_id, nome, tipo, saldo_inicial, data_saldo_inicial) values (:'casa', 'Poupança', 'poupanca', 1000, '2026-11-30') returning id as pp \gset
insert into contas (casa_id, nome, tipo, data_saldo_inicial) values (:'casa', 'Investimentos', 'investimento', '2026-11-30') returning id as inv \gset
insert into contas (casa_id, nome, tipo, titular_id, data_saldo_inicial) values (:'casa', 'Livre Leo', 'livre', :'L', '2026-11-30') returning id as ll \gset
insert into contas (casa_id, nome, tipo, titular_id, data_saldo_inicial) values (:'casa', 'Livre Ana', 'livre', :'B', '2026-11-30') returning id as lb \gset

insert into categorias (casa_id, nome, tipo) values (:'casa', 'Salário', 'receita') returning id as c_sal \gset
insert into categorias (casa_id, nome, tipo) values (:'casa', 'Renda extra', 'receita') returning id as c_extra \gset
insert into categorias (casa_id, nome, tipo, essencial) values (:'casa', 'Moradia', 'despesa', true) returning id as c_mor \gset
insert into categorias (casa_id, nome, tipo, essencial) values (:'casa', 'Energia', 'despesa', true) returning id as c_luz \gset
insert into categorias (casa_id, nome, tipo, essencial) values (:'casa', 'Água', 'despesa', true) returning id as c_agua \gset
insert into categorias (casa_id, nome, tipo, essencial) values (:'casa', 'Supermercado', 'despesa', true) returning id as c_sup \gset
insert into categorias (casa_id, nome, tipo) values (:'casa', 'Lazer', 'despesa') returning id as c_laz \gset
insert into categorias (casa_id, nome, tipo) values (:'casa', 'Assinaturas', 'despesa') returning id as c_ass \gset

insert into cartoes (casa_id, nome, titular_id, limite, dia_fechamento, dia_vencimento) values (:'casa', 'Inter', :'B', 7000, 6, 12) returning id as k_inter \gset
insert into cartoes (casa_id, nome, titular_id, limite, dia_fechamento, dia_vencimento) values (:'casa', 'Nubank', :'L', 1900, 5, 14) returning id as k_nu \gset

-- ---------------------------------------------------------------- contas fixas (despesa) e entrada mensal (receita)
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
values (:'casa', 'Aluguel', 'despesa', :'c_mor', 1832.11, 10, :'cj', '2026-12-01') returning id as f_alug \gset
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
values (:'casa', 'Luz', 'despesa', :'c_luz', 100, 15, :'cj', '2026-12-01');
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, forma, cartao_id, responsavel_id, inicio_mes)
values (:'casa', 'Netflix', 'despesa', :'c_ass', 55.90, 20, 'cartao', :'k_nu', :'L', '2026-12-01');
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
values (:'casa', 'Salário Ana', 'receita', :'c_sal', 12000, 5, :'cj', '2026-12-01') returning id as f_sb \gset
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
values (:'casa', 'Salário Leo', 'receita', :'c_sal', 4000, 5, :'cj', '2026-12-01') returning id as f_sl \gset
-- conta MENSAL (variável): lembrete sem valor, desde novembro
insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, dia_vencimento, conta_id, inicio_mes)
values (:'casa', 'Água', 'despesa', 'variavel', :'c_agua', 18, :'cj', '2026-11-01') returning id as f_agua \gset
-- removida em novembro: não pode aparecer em dezembro
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes, fim_mes)
values (:'casa', 'Academia', 'despesa', :'c_laz', 100, 5, :'cj', '2026-11-01', '2026-11-01');

-- ---------------------------------------------------------------- novembro (histórico p/ médias)
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa', 'despesa', 'Água nov', 80, '2026-11-15', :'cj', :'c_agua', :'f_agua');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id) values
 (:'casa', 'despesa', 'Mercado nov', 600, '2026-11-20', :'cj', :'c_sup'),
 (:'casa', 'despesa', 'Aluguel nov', 1800, '2026-11-10', :'cj', :'c_mor');

-- ---------------------------------------------------------------- dezembro: lançamentos
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_destino_id, categoria_id, recorrencia_id) values
 (:'casa', 'receita', 'Salário Ana',   12000, '2026-12-05', :'cj', :'c_sal', :'f_sb'),
 (:'casa', 'receita', 'Salário Leo',  4000, '2026-12-05', :'cj', :'c_sal', :'f_sl');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa', 'despesa', 'Aluguel', 1832.11, '2026-12-10', :'cj', :'c_mor', :'f_alug');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id)
values (:'casa', 'despesa', 'Mercado', 350, '2026-12-08', :'cj', :'c_sup');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id)
values (:'casa', 'transferencia', 'Aplicação', 200, '2026-12-07', :'cj', :'inv');
-- janeiro: renda avulsa e renda variável, lançadas à mão (aba Entrada mensal)
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_destino_id, categoria_id, natureza_receita) values
 (:'casa', 'receita', 'Freela', 300, '2027-01-08', :'cj', :'c_extra', 'avulsa'),
 (:'casa', 'receita', 'Vendas ML', 500, '2027-01-09', :'cj', :'c_extra', 'variavel');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id) values
 (:'casa', 'transferencia', 'Livre Leo', 500, '2026-12-05', :'cj', :'ll'),
 (:'casa', 'transferencia', 'Livre Ana',   500, '2026-12-05', :'cj', :'lb');

-- ---------------------------------------------------------------- cartões
insert into compras_cartao (casa_id, cartao_id, data_compra, descricao, categoria_id, valor_total, num_parcelas, responsavel_id) values
 (:'casa', :'k_inter', '2026-11-20', 'Mercado grande', :'c_sup', 300, 3, :'B'),   -- vence dez, jan, fev
 (:'casa', :'k_inter', '2026-11-25', 'Estorno mercado', :'c_sup', -50, 1, :'B'),  -- crédito em dez
 (:'casa', :'k_nu',    '2026-12-03', 'Cinema', :'c_laz', 120, 1, :'L'),           -- 03 < fecha 05 → vence 14/12
 (:'casa', :'k_nu',    '2026-12-10', 'TV', :'c_laz', 1000, 10, :'L');             -- 10 ≥ 05 → jan a out/27
update faturas set valor_informado = 80
 where cartao_id = :'k_inter' and competencia = '2026-12-01';                     -- banco mostra 80 (30 não lançados)
select id as fat_inter_dez from faturas where cartao_id = :'k_inter' and competencia = '2026-12-01' \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, fatura_id)
values (:'casa', 'pagamento_fatura', 'Fatura Inter dez', 80, '2026-12-12', :'cj', :'fat_inter_dez');

-- ---------------------------------------------------------------- dívidas
insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, num_parcelas, parcela_combinada)
values (:'casa', 'IPVA', 'governo', 3205, '2026-01-01', 7, 500) returning id as d_ipva \gset
insert into movimentos_divida (casa_id, divida_id, data, tipo, valor) values (:'casa', :'d_ipva', '2026-10-01', 'pagamento_anterior', 205);
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, divida_id)
values (:'casa', 'pagamento_divida', 'IPVA', 500, '2026-12-10', :'cj', :'d_ipva');
insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio) values (:'casa', 'Bosco', 'pessoa', 2660, '2026-01-01');
insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, num_parcelas, parcela_combinada)
values (:'casa', 'Loja', 'empresa', 1000, '2026-06-01', 13, 80);

-- ---------------------------------------------------------------- metas
insert into metas (casa_id, nome, valor_alvo, data_alvo, conta_id, reserva_emergencia)
values (:'casa', 'Reserva de emergência', 15000, '2027-12-01', :'pp', true) returning id as m_res \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id, meta_id)
values (:'casa', 'aporte_meta', 'Reserva dez', 1000, '2026-12-06', :'cj', :'pp', :'m_res');

-- ---------------------------------------------------------------- orçamento dez (manual)
insert into orcamento_itens (casa_id, competencia, alvo, categoria_id, valor_planejado) values
 (:'casa', '2026-12-01', 'categoria', :'c_sup', 800),
 (:'casa', '2026-12-01', 'categoria', :'c_laz', 200);
insert into orcamento_itens (casa_id, competencia, alvo, meta_id, valor_planejado) values (:'casa', '2026-12-01', 'meta', :'m_res', 1000);
insert into orcamento_itens (casa_id, competencia, alvo, membro_id, valor_planejado) values
 (:'casa', '2026-12-01', 'livre', :'L', 500),
 (:'casa', '2026-12-01', 'livre', :'B', 400);

\unset QUIET
\echo '=== C02/C04 competência e parcelas'
select ok('compra 20/11 Inter vence dez',  fn_competencia_compra(:'k_inter', '2026-11-20'), '2026-12-01'::date);
select ok('compra 05/11 Inter vence nov',  fn_competencia_compra(:'k_inter', '2026-11-05'), '2026-11-01'::date);
select ok('compra 10/12 Nubank vence jan', fn_competencia_compra(:'k_nu', '2026-12-10'), '2027-01-01'::date);
select ok('TV 10x: última parcela em out/27', (select max(competencia) from vw_parcelas where descricao = 'TV'), '2027-10-01'::date);
select ok('TV parcela de jan = 1/10', (select parcela_texto from vw_parcelas where descricao = 'TV' and competencia = '2027-01-01'), '1/10');
select ok('cor da parcela = cor do Leo', (select distinct cor_responsavel from vw_parcelas where descricao = 'TV'), '#2563EB');
select ok('soma das parcelas = total', (select sum(valor) from vw_parcelas where descricao = 'Mercado grande'), 300.00);

\echo '=== C07/C08 faturas e limite'
select ok('Inter dez previsto (100 - 50)', previsto, 50.00) from vw_faturas where id = :'fat_inter_dez';
select ok('Inter dez valor = informado', valor, 80.00) from vw_faturas where id = :'fat_inter_dez';
select ok('Inter dez diferença não lançada', diferenca_nao_lancada, 30.00) from vw_faturas where id = :'fat_inter_dez';
select ok('Inter dez paga', situacao, 'paga') from vw_faturas where id = :'fat_inter_dez';
select ok('Nubank dez vencida (14/12)', situacao, 'vencida') from vw_faturas where cartao = 'Nubank' and competencia = '2026-12-01';
select ok('Nubank jan aberta', situacao, 'aberta') from vw_faturas where cartao = 'Nubank' and competencia = '2027-01-01';
select ok('Inter limite usado', usado, 200.00) from vw_limite_cartoes where nome = 'Inter';
select ok('Nubank disponível (1900 - 120 - 1000)', disponivel, 780.00) from vw_limite_cartoes where nome = 'Nubank';
select ok('Nubank % usado', pct_usado, 58.9) from vw_limite_cartoes where nome = 'Nubank';

\echo '=== C05 saldos'
select ok('saldo Conjunta (após aplicar 200)', saldo, 13037.89) from vw_saldo_contas where nome = 'Conjunta';
select ok('saldo Poupança', saldo, 2000.00) from vw_saldo_contas where nome = 'Poupança';
select ok('saldo Investimentos', saldo, 200.00) from vw_saldo_contas where nome = 'Investimentos';
select ok('conta livre sem saldo', saldo, null::numeric) from vw_saldo_contas where nome = 'Livre Ana';

\echo '=== C09 dívidas'
select ok('IPVA saldo', saldo, 2500.00) from vw_saldo_dividas where credor = 'IPVA';
select ok('IPVA % quitado', pct_quitado, 22.0) from vw_saldo_dividas where credor = 'IPVA';
select ok('IPVA: 705 pagos ÷ parcela 500 = 1 de 7 pagas, faltam 6', parcelas_pagas || '/' || parcelas_faltam, '1/6') from vw_saldo_dividas where credor = 'IPVA';
select ok('IPVA: próxima parcela 500', proxima_parcela, 500.00) from vw_saldo_dividas where credor = 'IPVA';
select ok('IPVA: sem valor do acordo, sem economia', economia, null::numeric) from vw_saldo_dividas where credor = 'IPVA';
select ok('Loja: nada pago, 0 de 13', parcelas_pagas || '/' || parcelas_faltam, '0/13') from vw_saldo_dividas where credor = 'Loja';
select ok('Bosco: sem parcelas (nem contagem nem próxima parcela)', coalesce(parcelas_pagas::text, 'nulo') || '/' || coalesce(proxima_parcela::text, 'nulo'), 'nulo/nulo') from vw_saldo_dividas where credor = 'Bosco';

\echo '=== C10 metas'
select ok('reserva saldo', saldo, 1000.00) from vw_saldo_metas;
select ok('reserva %', pct, 6.7) from vw_saldo_metas;
select ok('reserva meses restantes', meses_restantes, 13) from vw_saldo_metas;
select ok('reserva aporte necessário', aporte_mensal_necessario, 1076.93) from vw_saldo_metas;

\echo '=== C14/C15 contas fixas e entrada mensal'
select ok('6 recorrências em dez (Academia removida)', (select count(*) from fn_recorrencias_mes(:'casa', '2026-12-01')), 6::bigint);
select ok('Aluguel paga', situacao, 'paga') from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Aluguel';
select ok('Luz pendente (vence hoje)', situacao, 'pendente') from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Luz';
select ok('Academia aparece em nov', (select count(*) from fn_recorrencias_mes(:'casa', '2026-11-01') where descricao = 'Academia'), 1::bigint);
select ok('Netflix no cartão, responsável Leo', (select responsavel_id::text from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Netflix'), :'L');
select ok('entradas dez: 2 mensais recebidas', (select count(*) from fn_entradas_mes(:'casa', '2026-12-01') where situacao = 'recebida'), 2::bigint);
select ok('entradas jan: 2 fixas pendentes + variável + avulsa', (select string_agg(natureza || ':' || situacao, ',' order by natureza, descricao) from fn_entradas_mes(:'casa', '2027-01-01')), 'fixa:pendente,fixa:pendente,variavel:recebida,avulsa:recebida');
select ok('salário lançado via Receber vira renda fixa', (select count(*) from lancamentos where natureza_receita = 'fixa'), 2::bigint);
select ok('Água (conta mensal) pendente em dez', situacao, 'pendente') from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Água';
select ok('Água: último valor pago (nov)', ultimo_valor || ' em ' || ultimo_mes, '80.00 em 2026-11-01') from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Água';
select ok('Água: sem valor previsto', valor_previsto, null::numeric) from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Água';
select ok('Aluguel volta em jan', (select situacao from fn_recorrencias_mes(:'casa', '2027-01-01') where descricao = 'Aluguel'), 'pendente');

\echo '=== C11/C12 consumo'
select ok('Supermercado (350 + 100 - 50)', valor, 400.00) from vw_gastos_categoria where categoria = 'Supermercado' and competencia = '2026-12-01';
select ok('Supermercado via cartão', via_cartao, 50.00) from vw_gastos_categoria where categoria = 'Supermercado' and competencia = '2026-12-01';
select ok('cartão Inter dez, Ana (100 - 50)', valor, 50.00) from vw_cartao_pessoa where nome = 'ana' and competencia = '2026-12-01';
select ok('cartão Nubank dez, Leo', valor, 120.00) from vw_cartao_pessoa where nome = 'leo' and competencia = '2026-12-01';
select ok('cor Ana no cartão', cor, '#DB2777') from vw_cartao_pessoa where nome = 'ana' and competencia = '2026-12-01';
select ok('estorno não conta como compra (Ana dez: 1 compra, valor líquido 50)', compras, 1::bigint) from vw_cartao_pessoa where nome = 'ana' and competencia = '2026-12-01';

\echo '=== C16 orçamento'
select ok('Moradia planejado vem da conta fixa', planejado, 1832.11) from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'Moradia';
select ok('Moradia no limite', situacao, 'no_limite') from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'Moradia';
select ok('Supermercado 50%', pct, 50.0) from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'Supermercado';
select ok('Salário planejado = fixas', planejado, 16000.00) from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'Salário';
select ok('IPVA planejado = parcela', planejado, 500.00) from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'IPVA';
select ok('Loja pendente', situacao, 'pendente') from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'Loja';
select ok('Bosco fora (sem parcela, sem pagamento)', (select count(*) from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'Bosco'), 0::bigint);
select ok('livre Ana estourado', situacao, 'estourado') from fn_orcamento_mes(:'casa', '2026-12-01') where nome = 'ana';

\echo '=== C22 aba Gastos mensais'
select ok('Supermercado: planejado/conta/cartão/total', (select planejado || '/' || pago_conta || '/' || cartao || '/' || total from fn_gastos_mes(:'casa', '2026-12-01') where categoria = 'Supermercado'), '800.00/350.00/50.00/400.00');
select ok('Energia planejada e não paga = pendente', situacao, 'pendente') from fn_gastos_mes(:'casa', '2026-12-01') where categoria = 'Energia';
select ok('Moradia no limite', situacao, 'no_limite') from fn_gastos_mes(:'casa', '2026-12-01') where categoria = 'Moradia';
select ok('5 categorias de despesa na aba', (select count(*) from fn_gastos_mes(:'casa', '2026-12-01')), 5::bigint);
select ok('detalhe Supermercado: 3 itens (Pix, 1/3, estorno)', (select count(*) from fn_gastos_itens(:'casa', '2026-12-01') where categoria_id = :'c_sup'), 3::bigint);
select ok('detalhe: itens de cartão com cor', (select count(*) from fn_gastos_itens(:'casa', '2026-12-01') where origem = 'cartao' and cor is not null), 3::bigint);
select ok('soma do detalhe = total da aba', (select sum(valor) from fn_gastos_itens(:'casa', '2026-12-01')), (select sum(total) from fn_gastos_mes(:'casa', '2026-12-01')));

\echo '=== C17 resumo do mês'
select ok('consumo planejado', consumo_planejado, 2988.01) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('sobra planejada', sobra_planejada, 10531.99) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('consumo realizado', consumo, 2352.11) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('investido', investido, 200.00) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('sobra (competência)', sobra, 10947.89) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('faturas do mês', faturas_do_mes, 200.00) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('sobra de caixa', sobra_caixa, 11037.89) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('fixas pendentes', fixas_pendentes, 155.90) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('entradas previstas', entradas_previstas, 16000.00) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('ainda falta sair (635,90 + 120 + 80)', falta_sair_mes, 835.90) from fn_resumo_mes(:'casa', '2026-12-01');
select ok('contas mensais pendentes: 1 (Água, ~80)', contas_mensais_pendentes || '/' || contas_mensais_estimado, '1/80.00') from fn_resumo_mes(:'casa', '2026-12-01');
select ok('jan: renda fixa/variável/avulsa', renda_fixa || '/' || renda_variavel || '/' || renda_avulsa, '0/500.00/300.00') from fn_resumo_mes(:'casa', '2027-01-01');
select ok('jan: planejado Renda extra = variáveis já lançadas', planejado || '/' || situacao, '800.00/atingido') from fn_orcamento_mes(:'casa', '2027-01-01') where nome = 'Renda extra';
select ok('jan: renda planejada = 16.000 fixa + 800 lançada', renda_planejada, 16800.00) from fn_resumo_mes(:'casa', '2027-01-01');

\echo '=== C18 indicadores'
select ok('taxa de poupança ((1000 + 200) / 16000)', taxa_poupanca, 7.5) from fn_indicadores(:'casa', '2026-12-01');
select ok('comprometimento crédito', comprometimento_credito, 4.4) from fn_indicadores(:'casa', '2026-12-01');
select ok('comprometimento fixas', comprometimento_fixas, 12.4) from fn_indicadores(:'casa', '2026-12-01');
select ok('% essencial', pct_essencial, 94.9) from fn_indicadores(:'casa', '2026-12-01');
select ok('reserva em meses (1000 / 2480)', reserva_meses, 0.4) from fn_indicadores(:'casa', '2026-12-01');
select ok('variação do consumo ((2352,11 - 2480) / 2480)', consumo_var_pct, -5.2) from fn_indicadores(:'casa', '2026-12-01');
select ok('renda nov = 0 → variação nula', renda_var_pct, null::numeric) from fn_indicadores(:'casa', '2026-12-01');

\echo '=== C19 posição atual'
select ok('patrimônio líquido', patrimonio_liquido, 7757.89) from fn_posicao(:'casa');
select ok('disponível (sem investimento; Água pelo último valor)', disponivel_para_gastar, 13657.89) from fn_posicao(:'casa');

\echo '=== C20/C21 exportação'
select ok('resumo nov-dez: 2 meses + total', (select count(*) from fn_resumo_periodo(:'casa', '2026-11-01', '2026-12-01')), 3::bigint);
select ok('resumo nov-dez: consumo total', (select consumo from fn_resumo_periodo(:'casa', '2026-11-01', '2026-12-01') where competencia is null), 4832.11);
select ok('export dez por grupo', (select string_agg(grupo || '=' || total, ' ' order by grupo) from
  (select grupo, sum(valor) as total from fn_movimentos_periodo(:'casa', '2026-12-01', '2026-12-31') group by grupo) t),
  'divida=500.00 entrada=16000.00 investimento=1200.00 livre=1000.00 pagamento_fatura=80.00 saida=2352.11');
select ok('export: saídas de cartão com cor', (select count(*) from fn_movimentos_periodo(:'casa', '2026-12-01', '2026-12-31') where grupo = 'saida' and cor is not null), 3::bigint);

\echo '=== Regras e segurança'
\set ON_ERROR_STOP off
\set QUIET on
\echo '>> espera erro: pagar a mesma conta fixa 2x no mês'
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa', 'despesa', 'Aluguel de novo', 1832.11, '2026-12-11', :'cj', :'c_mor', :'f_alug');
\echo '>> espera erro: compra no cartão com categoria de receita'
insert into compras_cartao (casa_id, cartao_id, data_compra, descricao, categoria_id, valor_total)
values (:'casa', :'k_nu', '2026-12-01', 'x', :'c_sal', 10);
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
\echo '>> espera erro: Ana tentando virar admin'
update membros set papel = 'admin' where usuario_id = :'B';
\echo '>> espera erro: cor é fixa'
update membros set cor = '#BE185D' where usuario_id = :'B';
\echo '>> espera erro: receita "fixa" sem vir de uma entrada mensal'
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_destino_id, categoria_id, natureza_receita)
values (:'casa', 'receita', 'x', 10, '2026-12-01', :'cj', :'c_extra', 'fixa');
\echo '>> espera erro: responsável em conta fixa paga na conta'
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, responsavel_id, inicio_mes)
values (:'casa', 'x', 'despesa', :'c_luz', 10, 1, :'cj', :'L', '2026-12-01');
\unset QUIET
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso: 0 lançamentos', (select count(*) from lancamentos), 0::bigint);
select ok('intruso: 0 fixas no mês', (select count(*) from fn_recorrencias_mes(:'casa', '2026-12-01')), 0::bigint);
select ok('intruso: resumo zerado', (select consumo from fn_resumo_mes(:'casa', '2026-12-01')), 0::numeric);
select ok('intruso: export vazio', (select count(*) from fn_movimentos_periodo(:'casa', '2026-01-01', '2027-12-31')), 0::bigint);

\echo '=== Permissões (GRANT): migration 20261130215308_permissoes'
select ok('authenticated lê todas as tabelas e views', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and not has_table_privilege('authenticated', c.oid, 'SELECT')), 0::bigint);
select ok('anon sem nenhuma permissão', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')), 0::bigint);
select ok('authenticated escreve nas 12 tabelas da casa', (select count(*) from unnest(array['contas', 'cartoes', 'categorias', 'recorrencias',
  'lancamentos', 'faturas', 'compras_cartao', 'parcelas_cartao', 'dividas', 'movimentos_divida', 'metas', 'orcamento_itens']) t
  where has_table_privilege('authenticated', t, 'INSERT') and has_table_privilege('authenticated', t, 'UPDATE')
    and has_table_privilege('authenticated', t, 'DELETE')), 12::bigint);
select ok('casas: sem insert/delete direto', has_table_privilege('authenticated', 'casas', 'INSERT, DELETE'), false);
select ok('casas/perfis: update só no nome', has_column_privilege('authenticated', 'casas', 'nome', 'UPDATE')
  and has_column_privilege('authenticated', 'perfis', 'nome', 'UPDATE')
  and not has_column_privilege('authenticated', 'perfis', 'id', 'UPDATE'), true);
select ok('membros: sem insert/update direto', has_table_privilege('authenticated', 'membros', 'INSERT, UPDATE'), false);
select ok('audit_log: só leitura', has_table_privilege('authenticated', 'audit_log', 'INSERT, UPDATE, DELETE'), false);

\set QUIET on
\echo '=== Cadastros (etapa 2): migration 20261130221000_cadastros'
-- bloqueia(): executa o comando como o usuário logado e falha o teste se ele NÃO for barrado
reset role;
create or replace function public.bloqueia(p_rotulo text, p_sql text) returns text
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    return 'ok  bloqueio: ' || p_rotulo || ' → ' || sqlerrm;
  end;
  raise exception 'FALHOU: % → deveria ter sido bloqueado', p_rotulo;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null

-- subcategorias
insert into categorias (casa_id, nome, tipo, essencial, pai_id) values (:'casa', 'Feira', 'despesa', true, :'c_sup') returning id as c_feira \gset
select ok('subcategoria criada embaixo de Supermercado', (select pai_id from categorias where id = :'c_feira'), :'c_sup'::uuid);
select bloqueia('subcategoria de subcategoria',
  format('insert into categorias (casa_id, nome, tipo, pai_id) values (%L, %L, %L, %L)', :'casa', 'Hortifruti', 'despesa', :'c_feira'));
select bloqueia('subcategoria de tipo diferente do pai',
  format('insert into categorias (casa_id, nome, tipo, pai_id) values (%L, %L, %L, %L)', :'casa', 'Bônus', 'receita', :'c_sup'));
select bloqueia('categoria pai de si mesma', format('update categorias set pai_id = id where id = %L', :'c_laz'));
select bloqueia('categoria com filhas virando subcategoria', format('update categorias set pai_id = %L where id = %L', :'c_mor', :'c_sup'));
select bloqueia('mudar o tipo do pai deixando filhas de outro tipo', format('update categorias set tipo = %L where id = %L', 'receita', :'c_sup'));

-- dias do cartão
select bloqueia('mudar fechamento de cartão com compras', format('update cartoes set dia_fechamento = 10 where id = %L', :'k_nu'));
select bloqueia('mudar vencimento de cartão com compras', format('update cartoes set dia_vencimento = 20 where id = %L', :'k_nu'));
update cartoes set limite = 2500 where id = :'k_nu';
select ok('limite de cartão com compras pode mudar', (select limite from cartoes where id = :'k_nu'), 2500.00::numeric);
insert into cartoes (casa_id, nome, titular_id, limite, dia_fechamento, dia_vencimento) values (:'casa', 'Cartão novo', :'L', 1000, 1, 8) returning id as k_novo \gset
update cartoes set dia_fechamento = 3, dia_vencimento = 10 where id = :'k_novo';
select ok('cartão sem compras pode mudar os dias', (select dia_fechamento || '/' || dia_vencimento from cartoes where id = :'k_novo'), '3/10');

-- perfis (políticas com select auth.uid()) e índices das FKs
select ok('perfis: Leo vê o próprio e o da Ana', (select count(*) from perfis), 2::bigint);
select ok('todas as FKs têm índice cobrindo', (select count(*) from pg_constraint c
  where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    and not exists (select 1 from pg_index i where i.indrelid = c.conrelid
      and array_to_string((i.indkey::int2[])[0:array_length(c.conkey, 1) - 1], ',') = array_to_string(c.conkey, ','))), 0::bigint);

\echo '=== Recorrências (etapa 3): migration 20261201193738_recorrencias'
-- novo valor a partir de jan/27: dez mantém o valor antigo, jan usa o novo, sem duplicar a conta
select ok('reajuste do Aluguel cria nova versão', fn_reajustar_recorrencia(:'f_alug', '2027-01-01', 1900) <> :'f_alug'::uuid, true);
select ok('dez mantém o Aluguel antigo', (select valor_previsto || ' ' || situacao from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Aluguel'), '1832.11 paga');
select ok('jan usa o Aluguel novo', (select valor_previsto || ' ' || situacao from fn_recorrencias_mes(:'casa', '2027-01-01') where descricao = 'Aluguel'), '1900.00 pendente');
select ok('Aluguel aparece uma vez em jan', (select count(*) from fn_recorrencias_mes(:'casa', '2027-01-01') where descricao = 'Aluguel'), 1::bigint);
select ok('versão antiga termina em dez', (select fim_mes from recorrencias where id = :'f_alug'), '2026-12-01'::date);
-- no primeiro mês não há passado: só troca o valor
select id as f_luz from recorrencias where descricao = 'Luz' \gset
select ok('reajuste no mês de início só troca o valor', fn_reajustar_recorrencia(:'f_luz', '2026-12-01', 110), :'f_luz'::uuid);
select ok('Luz com valor novo em dez', (select valor_previsto from recorrencias where id = :'f_luz'), 110.00::numeric);
-- (variável a pagar pode ter novo valor planejado desde a migration variavel_com_planejado; ver o fim do arquivo)
select bloqueia('reajustar com valor zero', format('select fn_reajustar_recorrencia(%L, %L, 0)', :'f_luz', '2027-01-01'));
-- pagamento órfão
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa', 'despesa', 'Luz jan', 120, '2027-01-14', :'cj', :'c_luz', :'f_luz');
select bloqueia('reajustar Luz em jan com jan já paga', format('select fn_reajustar_recorrencia(%L, %L, 130)', :'f_luz', '2027-01-01'));
select ok('Luz continua sem fim depois do bloqueio', (select fim_mes from recorrencias where id = :'f_luz'), null::date);
select bloqueia('remover Luz em dez com jan já paga', format('update recorrencias set fim_mes = %L where id = %L', '2026-12-01', :'f_luz'));
select bloqueia('mover início da Água para depois do mês pago', format('update recorrencias set inicio_mes = %L where id = %L', '2026-12-01', :'f_agua'));
update recorrencias set fim_mes = '2026-11-01' where id = :'f_agua';
select ok('remover Água em nov (último mês pago) é permitido', (select count(*) from fn_recorrencias_mes(:'casa', '2026-12-01') where descricao = 'Água'), 0::bigint);
select bloqueia('reajustar depois de removida', format('select fn_reajustar_recorrencia(%L, %L, 2000)', :'f_alug', '2027-02-01'));

\echo '=== Orçamento (etapa 5): migration 20261201194637_orcamento'
-- dez tem planejado digitado; jan começa vazio e recebe a cópia
select ok('jan sem orçamento digitado', (select count(*) from orcamento_itens where competencia = '2027-01-01'), 0::bigint);
select (select count(*) from orcamento_itens where competencia = '2026-12-01') as qtd_dez \gset
select ok('copiar dez → jan copia todos os itens', fn_copiar_orcamento(:'casa', '2027-01-01'), :qtd_dez::int);
select ok('Supermercado copiado com o mesmo valor', (select valor_planejado from orcamento_itens
  where competencia = '2027-01-01' and alvo = 'categoria' and categoria_id = :'c_sup'), 800.00::numeric);
-- nunca sobrescreve o que já foi planejado no mês
update orcamento_itens set valor_planejado = 950 where competencia = '2027-01-01' and alvo = 'categoria' and categoria_id = :'c_sup';
select ok('copiar de novo não copia nada', fn_copiar_orcamento(:'casa', '2027-01-15'), 0);
select ok('valor ajustado em jan fica intacto', (select valor_planejado from orcamento_itens
  where competencia = '2027-01-01' and alvo = 'categoria' and categoria_id = :'c_sup'), 950.00::numeric);
select ok('mês anterior sem orçamento copia 0', fn_copiar_orcamento(:'casa', '2026-10-01'), 0);
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso: copiar não vê o orçamento da casa', fn_copiar_orcamento(:'casa', '2027-02-01'), 0);
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select ok('fev continua vazio depois da tentativa do intruso', (select count(*) from orcamento_itens where competencia = '2027-02-01'), 0::bigint);

\echo '=== Perfis e carteiras: migration perfis_e_carteiras'
-- nome do cadastro vira o nome do perfil (o Supabase grava em raw_user_meta_data)
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
 ('44444444-4444-4444-4444-444444444444', 'caio@exemplo.com', '{"nome": "  Caio Lima  "}'),
 ('55555555-5555-5555-5555-555555555555', 'duda@exemplo.com', '{}');
set role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false) \g /dev/null
select ok('perfil nasce com o nome do cadastro', (select nome from perfis where id = '44444444-4444-4444-4444-444444444444'), 'Caio Lima'::text);
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false) \g /dev/null
select ok('sem nome no cadastro: começo do e-mail', (select nome from perfis where id = '55555555-5555-5555-5555-555555555555'), 'duda'::text);
select bloqueia('nome do perfil vazio', $$update perfis set nome = '   ' where id = '55555555-5555-5555-5555-555555555555'$$);
select ok('fn_definir_papel: anon não executa', has_function_privilege('anon', 'fn_definir_papel(uuid, uuid, papel_membro)', 'execute'), false);

-- papéis: só admin muda; a carteira nunca fica sem admin
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select bloqueia('membro se promove a admin', format('select fn_definir_papel(%L, %L, %L)', :'casa', :'B', 'admin'));
select bloqueia('membro rebaixa o admin', format('select fn_definir_papel(%L, %L, %L)', :'casa', :'L', 'membro'));
delete from membros where casa_id = :'casa' and usuario_id = :'L';  -- RLS: só admin remove (0 linhas, sem erro)
select ok('membro não remove o admin', (select count(*) from membros where casa_id = :'casa' and usuario_id = :'L'), 1::bigint);
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select bloqueia('intruso muda papel', format('select fn_definir_papel(%L, %L, %L)', :'casa', '33333333-3333-3333-3333-333333333333', 'admin'));
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select bloqueia('único admin se rebaixa', format('select fn_definir_papel(%L, %L, %L)', :'casa', :'L', 'membro'));
select bloqueia('único admin sai da carteira', format('delete from membros where casa_id = %L and usuario_id = %L', :'casa', :'L'));
select bloqueia('papel de quem não é da carteira', format('select fn_definir_papel(%L, %L, %L)', :'casa', '44444444-4444-4444-4444-444444444444', 'admin'));
select fn_definir_papel(:'casa', :'B', 'admin') \g /dev/null
select ok('admin promove a Ana', (select papel::text from membros where casa_id = :'casa' and usuario_id = :'B'), 'admin'::text);
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select fn_definir_papel(:'casa', :'L', 'membro') \g /dev/null
select ok('com 2 admins, um rebaixa o outro', (select papel::text from membros where casa_id = :'casa' and usuario_id = :'L'), 'membro'::text);
select bloqueia('Ana agora é a única admin e não se rebaixa', format('select fn_definir_papel(%L, %L, %L)', :'casa', :'B', 'membro'));
select fn_definir_papel(:'casa', :'L', 'admin') \g /dev/null
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select fn_definir_papel(:'casa', :'B', 'membro') \g /dev/null
select ok('papéis voltam ao original', (select string_agg(papel::text, ',' order by papel::text) from membros where casa_id = :'casa'), 'admin,membro'::text);
select bloqueia('cor continua fixa', format('update membros set cor = %L where casa_id = %L and usuario_id = %L', '#7C3AED', :'casa', :'L'));

-- várias carteiras: cada uma é um pote separado
select fn_criar_casa('Empresa do Leo', '#15803D') as casa2 \gset
select ok('Leo participa de 2 carteiras', (select count(*) from membros where usuario_id = :'L'), 2::bigint);
insert into contas (casa_id, nome, tipo, saldo_inicial, data_saldo_inicial) values (:'casa2', 'PJ', 'corrente', 5000, '2026-11-30');
select ok('a conta da empresa não entra na casa', (select count(*) from contas where casa_id = :'casa' and nome = 'PJ'), 0::bigint);
select ok('o resumo da casa não muda com a empresa', (select renda from fn_resumo_mes(:'casa', '2026-12-01')), 16000.00::numeric);
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select ok('Ana não vê a carteira da empresa', (select count(*) from casas where id = :'casa2'), 0::bigint);
select ok('Ana não vê as contas da empresa', (select count(*) from contas where casa_id = :'casa2'), 0::bigint);
select bloqueia('Ana não adiciona membros na empresa', format('select fn_adicionar_membro(%L, %L, %L)', :'casa2', 'ana@exemplo.com', '#DB2777'));
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null

\echo '=== Foto do perfil: migration avatares'
select ok('bucket avatares é privado e só aceita imagem', (select not public and file_size_limit = 2097152
  and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] from storage.buckets where id = 'avatares'), true);
-- Leo envia a foto na própria pasta e grava no perfil
insert into storage.objects (bucket_id, name) values ('avatares', :'L' || '/1.webp');
update perfis set avatar_path = :'L' || '/1.webp' where id = :'L';
select ok('Leo grava a foto no próprio perfil', (select avatar_path from perfis where id = :'L'), :'L' || '/1.webp');
select bloqueia('foto na pasta de outra pessoa', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'avatares', :'B' || '/x.webp'));
select bloqueia('perfil apontando para a pasta de outra pessoa', format('update perfis set avatar_path = %L where id = %L', :'B' || '/x.webp', :'L'));
select bloqueia('caminho com pasta extra', format('update perfis set avatar_path = %L where id = %L', :'L' || '/a/b.webp', :'L'));
-- Ana divide a casa com o Leo: vê a foto, mas não troca nem apaga
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select ok('Ana (mesma carteira) vê a foto do Leo', (select count(*) from storage.objects where bucket_id = 'avatares' and name = :'L' || '/1.webp'), 1::bigint);
update perfis set avatar_path = null where id = :'L';           -- RLS: 0 linhas
delete from storage.objects where name = :'L' || '/1.webp';     -- RLS: 0 linhas
select ok('Ana não apaga a foto do Leo', (select count(*) from storage.objects where name = :'L' || '/1.webp'), 1::bigint);
select ok('Ana não tira a foto do perfil do Leo', (select avatar_path from perfis where id = :'L'), :'L' || '/1.webp');
-- quem não divide carteira não vê
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso não vê a foto', (select count(*) from storage.objects where bucket_id = 'avatares'), 0::bigint);
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false) \g /dev/null
select ok('quem não tem carteira em comum não vê', fn_compartilha_carteira(:'L'), false);
select ok('nome de pasta estranho não dá erro', fn_compartilha_carteira('../nada'), false);
select ok('fn_compartilha_carteira: anon não executa', has_function_privilege('anon', 'fn_compartilha_carteira(text)', 'execute'), false);
-- Leo remove a própria foto
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
delete from storage.objects where name = :'L' || '/1.webp';
update perfis set avatar_path = null where id = :'L';
select ok('Leo apaga a própria foto', (select count(*) from storage.objects where bucket_id = 'avatares'), 0::bigint);

\echo '=== Categorias: excluir a principal leva as subcategorias (tudo ou nada)'
insert into categorias (casa_id, nome, tipo) values (:'casa2', 'Viagem', 'despesa') returning id as c_via \gset
insert into categorias (casa_id, nome, tipo, pai_id) values
 (:'casa2', 'Hotel', 'despesa', :'c_via'), (:'casa2', 'Passagem', 'despesa', :'c_via');
delete from categorias where id = :'c_via';
select ok('principal sem uso some com as 2 subcategorias',
  (select count(*) from categorias where casa_id = :'casa2' and nome in ('Viagem', 'Hotel', 'Passagem')), 0::bigint);
insert into categorias (casa_id, nome, tipo) values (:'casa2', 'Carro', 'despesa') returning id as c_car \gset
insert into categorias (casa_id, nome, tipo, pai_id) values (:'casa2', 'Combustível', 'despesa', :'c_car');
insert into categorias (casa_id, nome, tipo, pai_id) values (:'casa2', 'Seguro', 'despesa', :'c_car') returning id as c_seg \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id)
select :'casa2', 'despesa', 'Seguro do carro', 900, '2026-12-05', id, :'c_seg' from contas where casa_id = :'casa2' and nome = 'PJ';
select bloqueia('excluir a principal com subcategoria em uso', format('delete from categorias where id = %L', :'c_car'));
select ok('nada foi apagado (principal e as 2 subcategorias ficam)',
  (select count(*) from categorias where casa_id = :'casa2' and nome in ('Carro', 'Combustível', 'Seguro')), 3::bigint);
delete from categorias where nome = 'Combustível' and casa_id = :'casa2';
select ok('subcategoria sem uso sai sozinha', (select count(*) from categorias where casa_id = :'casa2' and pai_id = :'c_car'), 1::bigint);

\echo '=== Keep-alive: migration manter_ativo'
select ok('fn_ping devolve a hora do banco', fn_ping() is not null, true);
select ok('fn_ping: anon executa (é o toque diário do cron)', has_function_privilege('anon', 'fn_ping()', 'execute'), true);
select ok('fn_ping roda como quem chama (sem security definer)', (select prosecdef from pg_proc where proname = 'fn_ping'), false);
select ok('anon continua sem acesso a tabelas', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')), 0::bigint);

\echo '=== Sem caixinhas: migration remover_caixinhas'
-- Carteira "Empresa do Leo": Pets (com a subcategoria Ração); cada categoria tem a própria linha no Plano do mês
insert into categorias (casa_id, nome, tipo) values (:'casa2', 'Pets', 'despesa') returning id as c_pet \gset
insert into categorias (casa_id, nome, tipo, pai_id) values (:'casa2', 'Ração', 'despesa', :'c_pet') returning id as c_rac \gset
insert into categorias (casa_id, nome, tipo) values (:'casa2', 'Vendas', 'receita') returning id as c_ven \gset
select id as cj2 from contas where casa_id = :'casa2' and nome = 'PJ' \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, categoria_id) values
 (:'casa2', 'despesa', 'Vacina', 120, '2026-11-10', :'cj2', :'c_pet'),
 (:'casa2', 'despesa', 'Ração do ano', 1000, '2026-12-03', :'cj2', :'c_rac');
select ok('a tabela das caixinhas não existe mais', to_regclass('public.previstos') is null, true);
select ok('nem as funções delas', (select count(*) from pg_proc where proname in
  ('fn_previstos_mes', 'fn_previsto_grupo', 'fn_reajustar_previsto', 'tg_previsto_conflito')), 0::bigint);
select ok('nov: Pets sem planejado, gastou 120 (sem planejamento)', (select planejado || '/' || realizado || '/' || situacao
  from fn_orcamento_mes(:'casa2', '2026-11-01') where ref_id = :'c_pet'), '0/120.00/sem_planejamento');
select ok('dez: a Ração aparece na própria linha (1000)', (select realizado || '/' || situacao
  from fn_orcamento_mes(:'casa2', '2026-12-01') where ref_id = :'c_rac'), '1000.00/sem_planejamento');
insert into orcamento_itens (casa_id, competencia, alvo, categoria_id, valor_planejado) values (:'casa2', '2027-02-01', 'categoria', :'c_pet', 200);
select ok('fev: o valor digitado no orçamento é o planejado de Pets (200, nada gasto)', (select planejado || '/' || situacao
  from fn_orcamento_mes(:'casa2', '2027-02-01') where ref_id = :'c_pet'), '200.00/pendente');
select ok('gastos dez: Ração com o próprio pago', (select pago_conta || '/' || total from fn_gastos_mes(:'casa2', '2026-12-01')
  where categoria_id = :'c_rac'), '1000.00/1000.00');
select ok('detalhe dez: o item da Ração fica na Ração', (select count(*) from fn_gastos_itens(:'casa2', '2026-12-01') where categoria_id = :'c_rac'), 1::bigint);
select ok('soma do detalhe = total da aba', (select sum(valor) from fn_gastos_itens(:'casa2', '2026-12-01')),
  (select sum(total) from fn_gastos_mes(:'casa2', '2026-12-01')));

\echo '=== Compra com parcelas já pagas antes do cadastro'
insert into cartoes (casa_id, nome, titular_id, limite, dia_fechamento, dia_vencimento) values (:'casa2', 'Cartão PJ', :'L', 5000, 5, 12) returning id as k_pj \gset
-- 10x de 1.000 em 20/09/26: 1ª fatura out/26; 3 já pagas antes do app, então só 4/10 a 10/10, a partir de jan/27
insert into compras_cartao (casa_id, cartao_id, data_compra, descricao, categoria_id, valor_total, num_parcelas, parcelas_pagas_antes, responsavel_id)
values (:'casa2', :'k_pj', '2026-09-20', 'Pneus', :'c_car', 1000, 10, 3, :'L') returning id as cp_pneu \gset
select ok('cria só as 7 parcelas que faltam', (select count(*) || '/' || min(numero) || '/' || sum(valor) from parcelas_cartao where compra_id = :'cp_pneu'), '7/4/700.00');
select ok('a 4/10 cai na fatura de jan/27', (select competencia from vw_parcelas where compra_id = :'cp_pneu' and numero = 4), '2027-01-01'::date);
select ok('nenhuma parcela em fatura antiga', (select count(*) from vw_parcelas where compra_id = :'cp_pneu' and competencia < '2027-01-01'), 0::bigint);
update compras_cartao set parcelas_pagas_antes = 5 where id = :'cp_pneu';
select ok('mudou para 5 pagas: refaz as parcelas (6/10 em mar/27)', (select count(*) || '/' || min(competencia) from vw_parcelas where compra_id = :'cp_pneu'), '5/2027-03-01');
select ok('limite usado = só o que falta (500)', (select usado from vw_limite_cartoes where id = :'k_pj'), 500.00);
select bloqueia('todas as parcelas já pagas', format('update compras_cartao set parcelas_pagas_antes = 10 where id = %L', :'cp_pneu'));

\echo '=== search_path fixo: migration search_path_fixo'
select ok('toda função do app tem search_path fixo', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f' and p.proname not in ('ok', 'bloqueia')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0::bigint);

\echo '=== Lançamento cancelado (RF11): sai de todos os números e volta ao reativar'
insert into recorrencias (casa_id, descricao, tipo, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
values (:'casa2', 'Internet PJ', 'despesa', :'c_car', 200, 10, :'cj2', '2026-12-01') returning id as f_net \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, competencia, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa2', 'despesa', 'Internet PJ', 200, '2026-12-10', '2026-12-01', :'cj2', :'c_car', :'f_net') returning id as l_net \gset
select id as fat_pj from faturas where cartao_id = :'k_pj' and competencia = '2027-03-01' \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, fatura_id)
values (:'casa2', 'pagamento_fatura', 'Adianta fatura PJ', 100, '2026-12-12', :'cj2', :'fat_pj') returning id as l_fat \gset
select ok('antes: Internet PJ paga', (select situacao from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'f_net'), 'paga');
select ok('antes: fatura PJ com 100 pagos', (select pago from vw_faturas where id = :'fat_pj'), 100.00);
select saldo as saldo_pj from vw_saldo_contas where id = :'cj2' \gset
select consumo as consumo_pj from fn_resumo_mes(:'casa2', '2026-12-01') \gset

update lancamentos set status = 'cancelado' where id in (:'l_net', :'l_fat');
select ok('cancelado: o dinheiro volta ao saldo da conta', (select saldo from vw_saldo_contas where id = :'cj2'), :'saldo_pj'::numeric + 300);
select ok('cancelado: sai do consumo do mês', (select consumo from fn_resumo_mes(:'casa2', '2026-12-01')), :'consumo_pj'::numeric - 200);
select ok('cancelado: a conta fixa volta a ficar sem pagamento', (select valor_realizado from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'f_net'), null::numeric);
select ok('cancelado: a fatura volta a ficar em aberto', (select pago from vw_faturas where id = :'fat_pj'), 0::numeric);
select ok('cancelar fica na auditoria (antes efetivado, depois cancelado)', (select count(*) from audit_log
  where registro_id = :'l_net' and acao = 'UPDATE' and antes ->> 'status' = 'efetivado' and depois ->> 'status' = 'cancelado'), 1::bigint);

-- com o pagamento cancelado, a conta fixa pode ser paga de novo no mesmo mês
insert into lancamentos (casa_id, tipo, descricao, valor, data, competencia, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa2', 'despesa', 'Internet PJ (de novo)', 210, '2026-12-11', '2026-12-01', :'cj2', :'c_car', :'f_net') returning id as l_net2 \gset
select ok('novo pagamento vale no lugar do cancelado', (select valor_realizado from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'f_net'), 210.00);
select bloqueia('reativar com outro pagamento no mês', format('update lancamentos set status = %L where id = %L', 'efetivado', :'l_net'));
delete from lancamentos where id = :'l_net2';

update lancamentos set status = 'efetivado' where id in (:'l_net', :'l_fat');
select ok('reativado: saldo como antes', (select saldo from vw_saldo_contas where id = :'cj2'), :'saldo_pj'::numeric);
select ok('reativado: consumo como antes', (select consumo from fn_resumo_mes(:'casa2', '2026-12-01')), :'consumo_pj'::numeric);
select ok('reativado: conta fixa paga de novo', (select situacao from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'f_net'), 'paga');
select ok('reativado: fatura com 100 pagos de novo', (select pago from vw_faturas where id = :'fat_pj'), 100.00);

\echo '=== Primeiros passos (RF05): "Não mostrar mais" vale para a carteira'
select ok('começa visível', (select primeiros_passos_ocultos_em from casas where id = :'casa'), null::timestamptz);
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select fn_ocultar_primeiros_passos(:'casa') \g /dev/null
select ok('Ana (membro, não admin) esconde o card da casa', (select primeiros_passos_ocultos_em is not null from casas where id = :'casa'), true);
select bloqueia('Ana não mexe nos primeiros passos da empresa', format('select fn_ocultar_primeiros_passos(%L)', :'casa2'));
select bloqueia('Ana não altera o campo direto na tabela', format('update casas set primeiros_passos_ocultos_em = null where id = %L', :'casa'));
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select ok('Leo vê o card escondido também', (select primeiros_passos_ocultos_em is not null from casas where id = :'casa'), true);
select fn_ocultar_primeiros_passos(:'casa', false) \g /dev/null
select ok('mostrar de novo', (select primeiros_passos_ocultos_em from casas where id = :'casa'), null::timestamptz);
select ok('fn_ocultar_primeiros_passos: anon não executa', has_function_privilege('anon', 'fn_ocultar_primeiros_passos(uuid, boolean)', 'execute'), false);

\echo '=== Excluir carteira: só admin, com o nome certo, e não sobra nada (nem o histórico)'
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select bloqueia('Ana (membro) não exclui a carteira', format('select fn_excluir_casa(%L, %L)', :'casa', 'Casa de teste'));
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select bloqueia('nome errado não exclui', format('select fn_excluir_casa(%L, %L)', :'casa', 'Casa de test'));
select ok('nome errado: a carteira continua', (select count(*) from casas where id = :'casa'), 1::bigint);
select bloqueia('Leo não exclui a carteira de outra pessoa', format('select fn_excluir_casa(%L, %L)', gen_random_uuid(), 'Casa de teste'));
select bloqueia('não dá para apagar direto na tabela', format('delete from casas where id = %L', :'casa'));
select count(*) as lanc_casa2 from lancamentos where casa_id = :'casa2' \gset
select fn_excluir_casa(:'casa', '  Casa de teste ') \g /dev/null
reset role;
select ok('carteira apagada', (select count(*) from casas where id = :'casa'), 0::bigint);
select ok('nada da carteira sobra', (select (select count(*) from lancamentos where casa_id = :'casa') + (select count(*) from compras_cartao where casa_id = :'casa')
  + (select count(*) from faturas where casa_id = :'casa') + (select count(*) from contas where casa_id = :'casa') + (select count(*) from dividas where casa_id = :'casa')
  + (select count(*) from metas where casa_id = :'casa') + (select count(*) from membros where casa_id = :'casa')
  + (select count(*) from orcamento_itens where casa_id = :'casa') + (select count(*) from recorrencias where casa_id = :'casa')), 0::bigint);
select ok('histórico da carteira apagado também', (select count(*) from audit_log where casa_id = :'casa'), 0::bigint);
select ok('a outra carteira do Leo continua igual', (select count(*) from lancamentos where casa_id = :'casa2'), :'lanc_casa2'::bigint);
select ok('as pessoas continuam com conta', (select count(*) from perfis where id in (:'L', :'B')), 2::bigint);
select ok('fn_excluir_casa: anon não executa', has_function_privilege('anon', 'fn_excluir_casa(uuid, text)', 'execute'), false);

\echo '=== Privilégios mínimos: sem TRUNCATE/TRIGGER/REFERENCES para a API (hoje e em tabelas novas)'
select ok('nenhuma tabela com truncate/trigger/references para anon ou authenticated', (select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')), 0::bigint);
create table public.tmp_privilegios (id int);
select ok('tabela nova também nasce sem truncate', has_table_privilege('authenticated', 'public.tmp_privilegios', 'TRUNCATE')
  or has_table_privilege('anon', 'public.tmp_privilegios', 'TRUNCATE'), false);
drop table public.tmp_privilegios;

\echo '=== Contas a pagar e a receber: fixa, variável e avulsa (migrations tipo_avulsa, pagar_e_receber, avulsa_um_mes e avulsas_pendentes)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
insert into categorias (casa_id, nome, tipo) values (:'casa2', 'Impostos', 'despesa') returning id as c_imp \gset
insert into categorias (casa_id, nome, tipo) values (:'casa2', 'Comissões', 'receita') returning id as c_com \gset
select fixas_previstas as fx_antes, fixas_pendentes as fp_antes, entradas_previstas as en_antes from fn_resumo_mes(:'casa2', '2026-12-01') \gset

-- a pagar avulsa: IPVA, uma vez só, vence 20/12
insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes, fim_mes)
values (:'casa2', 'IPVA', 'despesa', 'avulsa', :'c_imp', 1200, 20, :'cj2', '2026-12-01', '2026-12-01') returning id as r_ipva \gset
select ok('avulsa a pagar aparece no mês dela, pendente', (select situacao || '/' || valor_referencia || '/' || vencimento
  from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'r_ipva'), 'pendente/1200.00/2026-12-20');
select ok('avulsa não aparece no mês seguinte', (select count(*) from fn_recorrencias_mes(:'casa2', '2027-01-01') where recorrencia_id = :'r_ipva'), 0::bigint);
select ok('avulsa entra no planejado automático da categoria', (select planejado_padrao from fn_orcamento_mes(:'casa2', '2026-12-01')
  where bloco = 'consumo' and ref_id = :'c_imp'), 1200.00);
select ok('avulsa não entra nas contas fixas previstas (comprometimento com fixas)', (select fixas_previstas from fn_resumo_mes(:'casa2', '2026-12-01')), :'fx_antes'::numeric);
select ok('avulsa não paga entra nas contas pendentes do Início (migration avulsas_pendentes)', (select fixas_pendentes from fn_resumo_mes(:'casa2', '2026-12-01')), :'fp_antes'::numeric + 1200);
select bloqueia('avulsa sem valor', format('insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, dia_vencimento, conta_id, inicio_mes, fim_mes)
  values (%L, %L, %L, %L, %L, 5, %L, %L, %L)', :'casa2', 'x', 'despesa', 'avulsa', :'c_imp', :'cj2', '2026-12-01', '2026-12-01'));
select bloqueia('avulsa valendo mais de um mês', format('insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
  values (%L, %L, %L, %L, %L, 10, 5, %L, %L)', :'casa2', 'x', 'despesa', 'avulsa', :'c_imp', :'cj2', '2026-12-01'));
select bloqueia('avulsa não tem "novo valor a partir de"', format('select fn_reajustar_recorrencia(%L, %L, 1300)', :'r_ipva', '2026-12-01'));

-- a receber avulsa: um freela combinado para 10/12 (hoje é 15/12)
insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes, fim_mes)
values (:'casa2', 'Freela site', 'receita', 'avulsa', :'c_ven', 3000, 10, :'cj2', '2026-12-01', '2026-12-01') returning id as r_free \gset
-- a receber variável: comissão todo dia 5, valor muda
insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, dia_vencimento, conta_id, inicio_mes)
values (:'casa2', 'Comissão', 'receita', 'variavel', :'c_com', 5, :'cj2', '2026-11-01') returning id as r_com \gset
select ok('renda avulsa atrasada se não entrou no dia', (select situacao from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'r_free'), 'atrasada');
select ok('renda prevista: soma a avulsa (3000); a variável não conta antes de entrar', (select entradas_previstas from fn_resumo_mes(:'casa2', '2026-12-01')), :'en_antes'::numeric + 3000);
select ok('variável sem recebimento: fora da renda planejada', (select count(*) from fn_orcamento_mes(:'casa2', '2026-12-01') where ref_id = :'c_com'), 0::bigint);
select bloqueia('renda variável com valor fixo', format('insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes)
  values (%L, %L, %L, %L, %L, 10, 5, %L, %L)', :'casa2', 'x', 'receita', 'variavel', :'c_com', :'cj2', '2026-12-01'));

-- Receber as duas (o app manda a conta e a recorrência; o tipo da renda o banco põe)
insert into lancamentos (casa_id, tipo, descricao, valor, data, competencia, conta_destino_id, categoria_id, recorrencia_id, natureza_receita)
values (:'casa2', 'receita', 'Freela site', 3000, '2026-12-15', '2026-12-01', :'cj2', :'c_ven', :'r_free', 'fixa'),
       (:'casa2', 'receita', 'Comissão', 800, '2026-12-05', '2026-12-01', :'cj2', :'c_com', :'r_com', 'fixa');
select ok('recebido herda o tipo da renda', (select string_agg(descricao || ':' || natureza_receita, ',' order by descricao) from lancamentos
  where recorrencia_id in (:'r_free', :'r_com')), 'Comissão:variavel,Freela site:avulsa');
select ok('rendas do mês com o tipo certo', (select string_agg(natureza || ':' || situacao, ',' order by natureza) from fn_entradas_mes(:'casa2', '2026-12-01')
  where recorrencia_id in (:'r_free', :'r_com')), 'variavel:recebida,avulsa:recebida');
select ok('renda avulsa planejada: o valor previsto, sem contar duas vezes', (select planejado_padrao from fn_orcamento_mes(:'casa2', '2026-12-01')
  where bloco = 'receitas' and ref_id = :'c_ven'), 3000.00);
select ok('renda variável entra no planejado depois de recebida', (select planejado_padrao from fn_orcamento_mes(:'casa2', '2026-12-01')
  where bloco = 'receitas' and ref_id = :'c_com'), 800.00);
select ok('resumo: variável e avulsa recebidas nas linhas certas', (select renda_variavel || '/' || renda_avulsa from fn_resumo_mes(:'casa2', '2026-12-01')), '800.00/3000.00');
select ok('variável: no mês seguinte mostra o último valor recebido', (select ultimo_valor || '/' || situacao from fn_recorrencias_mes(:'casa2', '2027-01-01')
  where recorrencia_id = :'r_com'), '800.00/pendente');
select bloqueia('receita "fixa" sem vir de uma renda fixa', format('insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_destino_id, categoria_id, natureza_receita)
  values (%L, %L, %L, 10, %L, %L, %L, %L)', :'casa2', 'receita', 'x', '2026-12-01', :'cj2', :'c_com', 'fixa'));
reset role;

\echo '=== Saldo inicial no começo do dia (migration saldo_inicio_do_dia)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
-- conta cadastrada hoje (15/12) com 1.000; no mesmo dia entram 300 e saem 100
insert into contas (casa_id, nome, tipo, saldo_inicial, data_saldo_inicial) values (:'casa2', 'Nova', 'corrente', 1000, '2026-12-15') returning id as c_nova \gset
select ok('conta nova: saldo = saldo inicial', (select saldo from vw_saldo_contas where id = :'c_nova'), 1000.00);
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_destino_id, categoria_id, natureza_receita)
values (:'casa2', 'receita', 'Venda no dia', 300, '2026-12-15', :'c_nova', :'c_ven', 'avulsa');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id)
values (:'casa2', 'transferencia', 'Para a PJ', 100, '2026-12-15', :'c_nova', :'cj2');
select ok('lançado no mesmo dia do saldo inicial já mexe no saldo', (select saldo from vw_saldo_contas where id = :'c_nova'), 1200.00);
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_destino_id, categoria_id, natureza_receita)
values (:'casa2', 'receita', 'Venda agendada', 50, '2026-12-20', :'c_nova', :'c_ven', 'avulsa');
select ok('agendado (data futura) ainda não mexe no saldo', (select saldo from vw_saldo_contas where id = :'c_nova'), 1200.00);
reset role;

\echo '=== Mesmo nome com titular diferente (migration nome_por_titular)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select fn_adicionar_membro(:'casa2', 'ana@exemplo.com', '#DB2777') \g /dev/null
insert into contas (casa_id, nome, tipo, titular_id, data_saldo_inicial) values (:'casa2', 'Banco do Brasil', 'corrente', :'L', '2026-12-01') returning id as bb_leo \gset
insert into contas (casa_id, nome, tipo, titular_id, data_saldo_inicial) values (:'casa2', 'Banco do Brasil', 'corrente', :'B', '2026-12-01') returning id as bb_ana \gset
insert into contas (casa_id, nome, tipo, data_saldo_inicial) values (:'casa2', 'Banco do Brasil', 'corrente', '2026-12-01') returning id as bb_cart \gset
select ok('3 contas "Banco do Brasil": Leo, Ana e da carteira', (select count(*) from contas where casa_id = :'casa2' and nome = 'Banco do Brasil'), 3::bigint);
select bloqueia('mesmo nome e mesmo titular', format('insert into contas (casa_id, nome, tipo, titular_id, data_saldo_inicial) values (%L, %L, %L, %L, %L)',
  :'casa2', 'Banco do Brasil', 'corrente', :'L', '2026-12-01'));
select bloqueia('mesmo nome, as duas sem titular', format('insert into contas (casa_id, nome, tipo, data_saldo_inicial) values (%L, %L, %L, %L)',
  :'casa2', 'PJ', 'corrente', '2026-12-01'));
select ok('rótulo com o titular quando o nome se repete', (select string_agg(fn_rotulo_conta(id), ' | ' order by fn_rotulo_conta(id)) from contas
  where id in (:'bb_leo', :'bb_ana', :'bb_cart')), 'Banco do Brasil · ana | Banco do Brasil · carteira | Banco do Brasil · leo');
select ok('nome único continua igual', fn_rotulo_conta(:'cj2'), 'PJ');
select ok('saldo das contas traz o rótulo', (select rotulo || ' / ' || nome from vw_saldo_contas where id = :'bb_ana'), 'Banco do Brasil · ana / Banco do Brasil');

insert into cartoes (casa_id, nome, titular_id, limite, dia_fechamento, dia_vencimento) values (:'casa2', 'Cartão PJ', :'B', 3000, 5, 14) returning id as k_pj_ana \gset
select bloqueia('cartão com mesmo nome e mesmo titular', format('insert into cartoes (casa_id, nome, titular_id, dia_fechamento, dia_vencimento) values (%L, %L, %L, 5, 14)',
  :'casa2', 'Cartão PJ', :'L'));
select ok('cartão: rótulo com o titular', fn_rotulo_cartao(:'k_pj') || ' / ' || fn_rotulo_cartao(:'k_pj_ana'), 'Cartão PJ · leo / Cartão PJ · ana');
insert into cartoes (casa_id, nome, titular_id, dia_fechamento, dia_vencimento) values (:'casa2', 'Único', :'L', 5, 14) returning id as k_unico \gset
select ok('cartão com nome único continua igual', fn_rotulo_cartao(:'k_unico'), 'Único');
select ok('fatura e limite mostram o rótulo', (select string_agg(distinct cartao, ',') from vw_faturas where cartao_id = :'k_pj')
  || ' / ' || (select rotulo from vw_limite_cartoes where id = :'k_pj'), 'Cartão PJ · leo / Cartão PJ · leo');
select ok('parcelas e uso por pessoa mostram o rótulo', (select string_agg(distinct cartao, ',') from vw_parcelas where cartao_id = :'k_pj')
  || ' / ' || (select string_agg(distinct cartao, ',') from vw_cartao_pessoa where cartao_id = :'k_pj'), 'Cartão PJ · leo / Cartão PJ · leo');
select ok('exportação mostra o rótulo do cartão e da conta', (select count(*) filter (where cartao = 'Cartão PJ · leo') > 0 from fn_movimentos_periodo(:'casa2', '2026-01-01', '2027-12-01')), true);

select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso: rótulo vazio (RLS)', fn_rotulo_conta(:'bb_leo') is null and fn_rotulo_cartao(:'k_pj') is null, true);
reset role;

\echo '=== Guardar numa meta: o dinheiro continua nas contas (o disponível desconta uma vez só)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
insert into contas (casa_id, nome, tipo, data_saldo_inicial) values (:'casa2', 'Poupança PJ', 'poupanca', '2026-12-01') returning id as pp2 \gset
insert into metas (casa_id, nome, conta_id) values (:'casa2', 'Caixa da empresa', :'cj2') returning id as mt_mesma \gset
insert into metas (casa_id, nome, conta_id) values (:'casa2', 'Reserva PJ', :'pp2') returning id as mt_outra \gset
select disponivel_para_gastar as disp0, patrimonio_liquido as pat0 from fn_posicao(:'casa2') \gset
select saldo as cj0 from vw_saldo_contas where id = :'cj2' \gset
-- Meta guardada na mesma conta de onde sai: origem = destino (o app faz assim)
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id, meta_id)
values (:'casa2', 'aporte_meta', 'Guardar no caixa', 500, '2026-12-15', :'cj2', :'cj2', :'mt_mesma');
select ok('meta na mesma conta: o saldo da conta não muda', (select saldo from vw_saldo_contas where id = :'cj2'), :'cj0'::numeric);
select ok('... o disponível cai 500 uma vez só', (select disponivel_para_gastar from fn_posicao(:'casa2')), :'disp0'::numeric - 500);
select ok('... e o patrimônio não muda', (select patrimonio_liquido from fn_posicao(:'casa2')), :'pat0'::numeric);
-- Meta guardada em outra conta: sai da PJ e entra na poupança
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id, meta_id)
values (:'casa2', 'aporte_meta', 'Guardar na reserva', 300, '2026-12-15', :'cj2', :'pp2', :'mt_outra');
select ok('meta em outra conta: sai 300 da PJ e entra 300 na poupança', (select saldo from vw_saldo_contas where id = :'cj2')
  || '/' || (select saldo from vw_saldo_contas where id = :'pp2'), (:'cj0'::numeric - 300) || '/300.00');
select ok('... disponível cai 800 no total (500 + 300) e o patrimônio continua igual', (select (disponivel_para_gastar - :'disp0'::numeric)
  || '/' || (patrimonio_liquido - :'pat0'::numeric) from fn_posicao(:'casa2')), '-800.00/0.00');
-- Resgatar 100: volta da poupança para a PJ
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, conta_destino_id, meta_id)
values (:'casa2', 'resgate_meta', 'Resgate da reserva', 100, '2026-12-15', :'pp2', :'cj2', :'mt_outra');
select ok('resgatar devolve: poupança 200, meta 200, disponível volta 100', (select saldo from vw_saldo_contas where id = :'pp2')
  || '/' || (select saldo from vw_saldo_metas where id = :'mt_outra')
  || '/' || (select disponivel_para_gastar - :'disp0'::numeric from fn_posicao(:'casa2')), '200.00/200.00/-700.00');
reset role;

\echo '=== Conta variável com valor planejado (migration variavel_com_planejado)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
-- Luz da empresa: variável, planejada em 150 a partir de jan/27, vence dia 10
insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, forma, inicio_mes)
values (:'casa2', 'Luz da empresa', 'despesa', 'variavel', :'c_pet', 150, 10, 'conta', '2027-01-01') returning id as rv_luz \gset
select ok('variável a pagar aceita valor planejado; sem pagamento, a referência é o planejado (150)',
  (select valor_previsto || '/' || valor_referencia || '/' || situacao from fn_recorrencias_mes(:'casa2', '2027-01-01') where recorrencia_id = :'rv_luz'),
  '150.00/150.00/pendente');
select ok('o planejado da variável entra no planejado da categoria (Pets jan/27: 150)',
  (select planejado from fn_orcamento_mes(:'casa2', '2027-01-01') where ref_id = :'c_pet'), 150.00);
select ok('e nas contas variáveis pendentes do resumo (1, estimado em 150)',
  (select contas_mensais_pendentes || '/' || contas_mensais_estimado from fn_resumo_mes(:'casa2', '2027-01-01')), '1/150.00');
insert into lancamentos (casa_id, tipo, descricao, valor, data, competencia, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa2', 'despesa', 'Luz da empresa', 170, '2027-01-10', '2027-01-01', :'cj2', :'c_pet', :'rv_luz');
select ok('paga com o valor real 170: diferença +20 do planejado',
  (select valor_realizado || '/' || diferenca || '/' || situacao from fn_recorrencias_mes(:'casa2', '2027-01-01') where recorrencia_id = :'rv_luz'),
  '170.00/20.00/paga');
select ok('variável a pagar aceita "novo valor a partir de" (mar/27: 180)', fn_reajustar_recorrencia(:'rv_luz', '2027-03-01', 180) is not null, true);
select ok('jan continua 150 e mar passa a 180', (select valor_previsto from fn_recorrencias_mes(:'casa2', '2027-01-01') where descricao = 'Luz da empresa')
  || '/' || (select valor_previsto from fn_recorrencias_mes(:'casa2', '2027-03-01') where descricao = 'Luz da empresa'), '150.00/180.00');
select bloqueia('reajustar renda variável continua bloqueado', format('select fn_reajustar_recorrencia(%L, %L, 90)', :'r_com', '2027-01-01'));
select bloqueia('renda variável continua sem valor', format('insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, forma, conta_id, inicio_mes)
  values (%L, %L, %L, %L, %L, 500, 5, %L, %L, %L)', :'casa2', 'Comissão', 'receita', 'variavel', :'c_ven', 'conta', :'cj2', '2027-01-01'));
select bloqueia('fixa continua exigindo valor', format('insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, dia_vencimento, forma, inicio_mes)
  values (%L, %L, %L, %L, %L, 5, %L, %L)', :'casa2', 'Internet', 'despesa', 'fixa', :'c_pet', 'conta', '2027-01-01'));
reset role;

\echo '=== Para confirmar: não foi cobrada este mês e lembrar amanhã (migration confirmar_pagamentos)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
-- IPVA (avulsa, 1.200, vence 20/12, conta PJ) segue pendente em dez/26; hoje é 15/12
select fixas_pendentes_mes as fxp0, disponivel_para_gastar as disp1, dividas_planejadas_pendentes as dvp0 from fn_posicao(:'casa2') \gset
select fixas_pendentes as rfp0 from fn_resumo_mes(:'casa2', '2026-12-01') \gset
insert into ajustes_mes (casa_id, recorrencia_id, competencia, lembrar_em) values (:'casa2', :'r_ipva', '2026-12-01', '2026-12-16') returning id as aj_ipva \gset
select ok('lembrar amanhã não muda nenhum cálculo (continua pendente, 1.200)',
  (select situacao || '/' || valor_referencia from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'r_ipva'), 'pendente/1200.00');
update ajustes_mes set nao_cobrada = true where id = :'aj_ipva';
select ok('não cobrada: situação própria e sem valor de referência',
  (select situacao || '/' || coalesce(valor_referencia::text, 'nulo') from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'r_ipva'), 'nao_cobrada/nulo');
select ok('... sai do planejado da categoria (Impostos dez/26)',
  coalesce((select planejado from fn_orcamento_mes(:'casa2', '2026-12-01') where ref_id = :'c_imp'), 0), 0::numeric);
select ok('... sai das contas pendentes do resumo', (select fixas_pendentes from fn_resumo_mes(:'casa2', '2026-12-01')), :'rfp0'::numeric - 1200);
select ok('... e do disponível para gastar (sobe 1.200)', (select (fixas_pendentes_mes - :'fxp0'::numeric) || '/' || (disponivel_para_gastar - :'disp1'::numeric)
  from fn_posicao(:'casa2')), '-1200.00/1200.00');
select ok('não cobrada só vale para aquele mês', (select count(*) from fn_recorrencias_mes(:'casa2', '2027-01-01') where situacao = 'nao_cobrada'), 0::bigint);
update ajustes_mes set nao_cobrada = false where id = :'aj_ipva';
select ok('desfazer: volta a pendente e ao disponível', (select situacao from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'r_ipva')
  || '/' || (select disponivel_para_gastar - :'disp1'::numeric from fn_posicao(:'casa2')), 'pendente/0.00');
update ajustes_mes set nao_cobrada = true where id = :'aj_ipva';
insert into lancamentos (casa_id, tipo, descricao, valor, data, competencia, conta_origem_id, categoria_id, recorrencia_id)
values (:'casa2', 'despesa', 'IPVA', 1200, '2026-12-15', '2026-12-01', :'cj2', :'c_imp', :'r_ipva');
select ok('marcada como não cobrada e paga mesmo assim: vale o pagamento',
  (select situacao || '/' || valor_realizado from fn_recorrencias_mes(:'casa2', '2026-12-01') where recorrencia_id = :'r_ipva'), 'paga/1200.00');

-- Parcela de dívida não cobrada: sai do bloco Dívidas do mês (até o valor digitado no Planejamento)
insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, parcela_combinada, dia_vencimento, num_parcelas)
values (:'casa2', 'Empréstimo do tio', 'pessoa', 1000, '2026-10-01', 200, 20, 5) returning id as d_tio \gset
insert into orcamento_itens (casa_id, competencia, alvo, divida_id, valor_planejado) values (:'casa2', '2026-12-01', 'divida', :'d_tio', 250);
select ok('dívida planejada no mês: 250 (digitado)', (select planejado from fn_orcamento_mes(:'casa2', '2026-12-01') where ref_id = :'d_tio'), 250.00);
select dividas_planejadas_pendentes as dvp1 from fn_posicao(:'casa2') \gset
insert into ajustes_mes (casa_id, divida_id, competencia, nao_cobrada) values (:'casa2', :'d_tio', '2026-12-01', true);
select ok('parcela não cobrada: sai do planejado de dívidas do mês', (select count(*) from fn_orcamento_mes(:'casa2', '2026-12-01') where ref_id = :'d_tio'), 0::bigint);
select ok('... e do disponível (dívidas planejadas pendentes caem 250)', (select dividas_planejadas_pendentes from fn_posicao(:'casa2')), :'dvp1'::numeric - 250);
select ok('... no mês seguinte volta a parcela combinada (200)', (select planejado from fn_orcamento_mes(:'casa2', '2027-01-01') where ref_id = :'d_tio'), 200.00);

select bloqueia('renda não pode ser marcada como não cobrada', format('insert into ajustes_mes (casa_id, recorrencia_id, competencia, nao_cobrada) values (%L, %L, %L, true)',
  :'casa2', :'r_com', '2026-12-01'));
select bloqueia('ajuste sem conta nem dívida', format('insert into ajustes_mes (casa_id, competencia, nao_cobrada) values (%L, %L, true)', :'casa2', '2026-12-01'));
select bloqueia('ajuste com conta e dívida ao mesmo tempo', format('insert into ajustes_mes (casa_id, recorrencia_id, divida_id, competencia) values (%L, %L, %L, %L)',
  :'casa2', :'f_net', :'d_tio', '2026-12-01'));
select bloqueia('dois ajustes da mesma conta no mesmo mês', format('insert into ajustes_mes (casa_id, recorrencia_id, competencia) values (%L, %L, %L)',
  :'casa2', :'r_ipva', '2026-12-01'));
select bloqueia('mês precisa ser o dia 1', format('insert into ajustes_mes (casa_id, recorrencia_id, competencia) values (%L, %L, %L)',
  :'casa2', :'f_net', '2026-12-15'));
-- Conta excluída leva os ajustes junto
insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, conta_id, inicio_mes, fim_mes)
values (:'casa2', 'Taxa avulsa', 'despesa', 'avulsa', :'c_imp', 50, 28, :'cj2', '2026-12-01', '2026-12-01') returning id as r_taxa \gset
insert into ajustes_mes (casa_id, recorrencia_id, competencia, nao_cobrada) values (:'casa2', :'r_taxa', '2026-12-01', true);
delete from recorrencias where id = :'r_taxa';
select ok('excluir a conta apaga os ajustes dela', (select count(*) from ajustes_mes where recorrencia_id = :'r_taxa'), 0::bigint);

select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select ok('Ana (membro) vê os ajustes da carteira', (select count(*) from ajustes_mes where casa_id = :'casa2'), 2::bigint);
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso não vê ajustes (RLS)', (select count(*) from ajustes_mes), 0::bigint);
select bloqueia('intruso não marca conta de outra carteira', format('insert into ajustes_mes (casa_id, recorrencia_id, competencia, nao_cobrada) values (%L, %L, %L, true)',
  :'casa2', :'f_net', '2027-01-01'));
reset role;

\echo '=== Dívidas por acordo e parcelas, sem juros (migration dividas_acordo_parcelas)'
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
-- Acordo: devia 1.600 (original), fechou em 1.000 em 10 parcelas de 100; 3 já pagas antes da plataforma
insert into dividas (casa_id, credor, tipo_credor, valor_original, valor_acordo, data_inicio, num_parcelas, parcela_combinada, parcelas_pagas_antes, dia_vencimento)
values (:'casa2', 'Cartão antigo', 'banco', 1600, 1000, '2026-12-01', 10, 100, 3, 15) returning id as d_acordo \gset
select ok('com acordo, o saldo conta a partir do acordo (1.000)', (select valor_devido from vw_saldo_dividas where id = :'d_acordo'), 1000.00);
select saldo as cj_acordo from vw_saldo_contas where id = :'cj2' \gset
select ok('3 pagas antes abatem 300: saldo 700, 30% quitado', (select saldo || '/' || pct_quitado from vw_saldo_dividas where id = :'d_acordo'), '700.00/30.0');
select ok('3 de 10 pagas, faltam 7; próxima parcela 100', (select parcelas_pagas || '/' || parcelas_faltam || '/' || proxima_parcela from vw_saldo_dividas where id = :'d_acordo'), '3/7/100.00');
select ok('economizou 600 no acordo (1.600 → 1.000)', (select economia from vw_saldo_dividas where id = :'d_acordo'), 600.00);
select ok('pagas antes não tiram dinheiro da conta', (select saldo from vw_saldo_contas where id = :'cj2'), :'cj_acordo'::numeric);
-- Um pagamento que cobre 2 parcelas conta 2
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, divida_id)
values (:'casa2', 'pagamento_divida', 'Pagamento Cartão antigo', 200, '2026-12-15', :'cj2', :'d_acordo');
select ok('pagou 200: 5 de 10, faltam 5, saldo 500', (select parcelas_pagas || '/' || parcelas_faltam || '/' || saldo from vw_saldo_dividas where id = :'d_acordo'), '5/5/500.00');
select ok('pagamento de dívida sai da conta', (select saldo from vw_saldo_contas where id = :'cj2'), :'cj_acordo'::numeric - 200);
-- Parcela com centavos: 1.000 em 3 de 333,33; a última fecha em 333,34 e quita
insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, num_parcelas, parcela_combinada)
values (:'casa2', 'Dentista', 'pessoa', 1000, '2026-12-01', 3, 333.33) returning id as d_dent \gset
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, divida_id)
values (:'casa2', 'pagamento_divida', 'Dentista 1', 333.33, '2026-12-15', :'cj2', :'d_dent'), (:'casa2', 'pagamento_divida', 'Dentista 2', 333.33, '2026-12-15', :'cj2', :'d_dent');
select ok('2 de 3 pagas e a próxima é o que falta (333,34)', (select parcelas_pagas || '/' || proxima_parcela from vw_saldo_dividas where id = :'d_dent'), '2/333.34');
insert into lancamentos (casa_id, tipo, descricao, valor, data, conta_origem_id, divida_id)
values (:'casa2', 'pagamento_divida', 'Dentista 3', 333.34, '2026-12-15', :'cj2', :'d_dent');
select ok('quitada: 3 de 3, sem próxima parcela', (select quitada || '/' || parcelas_pagas || '/' || coalesce(proxima_parcela::text, 'nulo') from vw_saldo_dividas where id = :'d_dent'), 'true/3/nulo');
-- Sem parcelas: só o saldo
insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio) values (:'casa2', 'Amigo', 'pessoa', 400, '2026-12-01') returning id as d_amigo \gset
select ok('sem parcelas: sem contagem e sem planejado no mês', (select coalesce(parcelas_pagas::text, 'nulo') from vw_saldo_dividas where id = :'d_amigo')
  || '/' || (select count(*) from fn_orcamento_mes(:'casa2', '2026-12-01') where ref_id = :'d_amigo'), 'nulo/0');
select ok('só o original: o saldo sai do original (400) e não há economia', (select saldo || '/' || coalesce(economia::text, 'nulo') from vw_saldo_dividas where id = :'d_amigo'), '400.00/nulo');
-- Renegociação com taxa: o acordo ficou maior que o original; conta o acordo, sem economia
insert into dividas (casa_id, credor, tipo_credor, valor_original, valor_acordo, data_inicio) values (:'casa2', 'Financeira', 'banco', 500, 650, '2026-12-01') returning id as d_fin \gset
select ok('acordo maior que o original: saldo 650, sem economia', (select saldo || '/' || coalesce(economia::text, 'nulo') from vw_saldo_dividas where id = :'d_fin'), '650.00/nulo');
select ok('o campo "antes do acordo" saiu do cadastro', (select count(*) from information_schema.columns where table_name = 'dividas' and column_name = 'valor_antes_acordo'), 0::bigint);
select bloqueia('valor do acordo zero', format('insert into dividas (casa_id, credor, tipo_credor, valor_original, valor_acordo, data_inicio) values (%L, %L, %L, 100, 0, %L)',
  :'casa2', 'x', 'pessoa', '2026-12-01'));
select ok('parcelada: a parcela entra no planejado do mês (100)', (select planejado from fn_orcamento_mes(:'casa2', '2027-01-01') where ref_id = :'d_acordo'), 100.00);
select ok('os juros saíram do cadastro', (select count(*) from information_schema.columns where table_name = 'dividas' and column_name = 'taxa_juros_mensal'), 0::bigint);
select bloqueia('parcela sem número de parcelas', format('insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, parcela_combinada) values (%L, %L, %L, 100, %L, 50)',
  :'casa2', 'x', 'pessoa', '2026-12-01'));
select bloqueia('número de parcelas sem a parcela', format('insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, num_parcelas) values (%L, %L, %L, 100, %L, 2)',
  :'casa2', 'x', 'pessoa', '2026-12-01'));
select bloqueia('mais parcelas pagas antes do que o total', format('insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, num_parcelas, parcela_combinada, parcelas_pagas_antes) values (%L, %L, %L, 100, %L, 2, 50, 3)',
  :'casa2', 'x', 'pessoa', '2026-12-01'));
select bloqueia('pagas antes numa dívida sem parcelas', format('insert into dividas (casa_id, credor, tipo_credor, valor_original, data_inicio, parcelas_pagas_antes) values (%L, %L, %L, 100, %L, 1)',
  :'casa2', 'x', 'pessoa', '2026-12-01'));
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso não vê o saldo das dívidas (RLS na view)', (select count(*) from vw_saldo_dividas where casa_id = :'casa2'), 0::bigint);
reset role;

\echo '=== Comprovantes de pagamento (migration comprovantes)'
select ok('bucket comprovantes é privado, até 4 MB, só imagem e PDF', (select not public and file_size_limit = 4194304
  and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] from storage.buckets where id = 'comprovantes'), true);
select ok('pasta com nome estranho não é de ninguém (sem erro de conversão)', fn_membro_da_pasta('../abc'), false);
set role authenticated;
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
-- casa2 hoje: Leo e Ana. casa3: só o Leo.
select fn_criar_casa('Viagem do Leo', '#7C3AED') as casa3 \gset
select id as l_comp from lancamentos where casa_id = :'casa2' and descricao = 'Pagamento Cartão antigo' \gset
select :'casa2' || '/' || gen_random_uuid() || '.jpg' as arq1, :'casa2' || '/' || gen_random_uuid() || '.pdf' as arq_grande,
       :'casa2' || '/' || gen_random_uuid() || '.jpg' as arq_sumido, :'casa3' || '/' || gen_random_uuid() || '.jpg' as arq_outra \gset
insert into storage.objects (bucket_id, name, metadata) values ('comprovantes', :'arq1', '{"size": 300000}'), ('comprovantes', :'arq_outra', '{"size": 1000}');
update lancamentos set comprovante_path = :'arq1' where id = :'l_comp';
select ok('Leo anexa o comprovante na pasta da casa', (select comprovante_path from lancamentos where id = :'l_comp'), :'arq1');
select bloqueia('comprovante apontando para a pasta de outra casa', format('update lancamentos set comprovante_path = %L where id = %L', :'arq_outra', :'l_comp'));
select bloqueia('comprovante que não foi enviado', format('update lancamentos set comprovante_path = %L where id = %L', :'arq_sumido', :'l_comp'));
select bloqueia('comprovante com pasta extra', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'comprovantes', :'casa2' || '/a/b.jpg'));
select bloqueia('arquivo na pasta de uma casa de que não é membro', format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'comprovantes', '00000000-0000-0000-0000-0000000000aa/' || gen_random_uuid() || '.jpg'));
-- Cota: 100 MB por casa, pelo tamanho real dos arquivos
insert into storage.objects (bucket_id, name, metadata) values ('comprovantes', :'arq_grande', '{"size": 110000000}');
select bloqueia('passou da cota de 100 MB da casa', format('update lancamentos set comprovante_path = %L where id = %L', :'arq_grande', :'l_comp'));
delete from storage.objects where bucket_id = 'comprovantes' and name = :'arq_grande';
select ok('o arquivo grande foi apagado (o comprovante antigo continua)', (select comprovante_path from lancamentos where id = :'l_comp'), :'arq1');
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select ok('Ana (mesma carteira) vê o comprovante do Leo', (select count(*) from storage.objects where bucket_id = 'comprovantes' and name = :'arq1'), 1::bigint);
select ok('Ana não vê os comprovantes de outra carteira do Leo', (select count(*) from storage.objects where bucket_id = 'comprovantes' and name = :'arq_outra'), 0::bigint);
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false) \g /dev/null
select ok('intruso não vê comprovante nenhum', (select count(*) from storage.objects where bucket_id = 'comprovantes'), 0::bigint);
select bloqueia('intruso não envia para a pasta da casa', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'comprovantes', :'casa2' || '/' || gen_random_uuid() || '.jpg'));
delete from storage.objects where bucket_id = 'comprovantes' and name = :'arq1';  -- RLS: 0 linhas
select set_config('request.jwt.claim.sub', :'L', false) \g /dev/null
select ok('intruso não apaga comprovante', (select count(*) from storage.objects where name = :'arq1'), 1::bigint);
update lancamentos set comprovante_path = null where id = :'l_comp';
delete from storage.objects where bucket_id = 'comprovantes' and name = :'arq1';
select ok('remover: o lançamento fica sem comprovante e o arquivo sai do Storage',
  (select coalesce(comprovante_path, 'nulo') from lancamentos where id = :'l_comp') || '/' || (select count(*) from storage.objects where name = :'arq1'), 'nulo/0');
reset role;
