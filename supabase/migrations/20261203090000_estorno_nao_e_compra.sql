-- =============================================================================
-- TxS Finances • C12b: estorno não conta como compra
-- O uso do cartão por pessoa mostrava "2 compras" para uma compra + um estorno.
-- O valor continua líquido (compra − estorno); só a contagem passa a ignorar estornos.
-- =============================================================================
create or replace view vw_cartao_pessoa with (security_invoker = true) as
select i.casa_id, i.competencia, i.cartao_id, k.nome as cartao, i.responsavel_id, pf.nome, m.cor,
       sum(i.valor) as valor, count(distinct i.compra_id) filter (where i.valor > 0) as compras
from vw_consumo_itens i
join cartoes k on k.id = i.cartao_id
join membros m on m.casa_id = i.casa_id and m.usuario_id = i.responsavel_id
join perfis pf on pf.id = i.responsavel_id
where i.origem = 'cartao'
group by i.casa_id, i.competencia, i.cartao_id, k.nome, i.responsavel_id, pf.nome, m.cor;
