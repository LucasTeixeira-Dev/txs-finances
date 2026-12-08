-- Contas e cartões: o nome só não pode se repetir com o MESMO titular (ex.: "Banco do Brasil" de cada um).
-- Quando o nome se repete na carteira, as telas, os avisos e a exportação mostram "Nome · Titular"
-- (ou "· carteira", sem titular): fn_rotulo_conta / fn_rotulo_cartao. Nome único continua igual.

alter table contas drop constraint contas_casa_id_nome_key;
alter table contas add constraint contas_nome_titular_key unique nulls not distinct (casa_id, nome, titular_id);
alter table cartoes drop constraint cartoes_casa_id_nome_key;
alter table cartoes add constraint cartoes_nome_titular_key unique nulls not distinct (casa_id, nome, titular_id);

create or replace function fn_rotulo_conta(p_conta uuid) returns text
language sql stable set search_path = public, pg_temp as $$
  select c.nome || case
    when exists (select 1 from contas o where o.casa_id = c.casa_id and o.nome = c.nome and o.id <> c.id)
    then ' · ' || case when c.titular_id is null then 'carteira'
                       else coalesce(nullif(split_part(btrim(pf.nome), ' ', 1), ''), 'titular') end
    else '' end
  from contas c left join perfis pf on pf.id = c.titular_id
  where c.id = p_conta
$$;

create or replace function fn_rotulo_cartao(p_cartao uuid) returns text
language sql stable set search_path = public, pg_temp as $$
  select k.nome || case
    when exists (select 1 from cartoes o where o.casa_id = k.casa_id and o.nome = k.nome and o.id <> k.id)
    then ' · ' || case when k.titular_id is null then 'carteira'
                       else coalesce(nullif(split_part(btrim(pf.nome), ' ', 1), ''), 'titular') end
    else '' end
  from cartoes k left join perfis pf on pf.id = k.titular_id
  where k.id = p_cartao
$$;

revoke execute on function fn_rotulo_conta(uuid), fn_rotulo_cartao(uuid) from public, anon;
grant  execute on function fn_rotulo_conta(uuid), fn_rotulo_cartao(uuid) to authenticated;

-- Views: mesmas colunas de antes; o nome do cartão vira o rótulo e as de saldo/limite ganham "rotulo" no fim.

create or replace view vw_saldo_contas with (security_invoker = true) as
 SELECT c.id,
    c.casa_id,
    c.nome,
    c.tipo,
    c.titular_id,
    c.ativa,
        CASE
            WHEN c.tipo = 'livre'::tipo_conta THEN NULL::numeric
            ELSE c.saldo_inicial + COALESCE(sum(l.valor) FILTER (WHERE l.conta_destino_id = c.id), 0::numeric) - COALESCE(sum(l.valor) FILTER (WHERE l.conta_origem_id = c.id), 0::numeric)
        END AS saldo,
    fn_rotulo_conta(c.id) AS rotulo
   FROM contas c
     LEFT JOIN lancamentos l ON l.status = 'efetivado'::status_lancamento AND l.data >= c.data_saldo_inicial AND l.data <= fn_hoje() AND (l.conta_origem_id = c.id OR l.conta_destino_id = c.id)
  GROUP BY c.id;

create or replace view vw_faturas with (security_invoker = true) as
 WITH base AS (
         SELECT f.id,
            f.casa_id,
            f.cartao_id,
            f.competencia,
            f.data_fechamento,
            f.data_vencimento,
            f.valor_informado,
            f.criado_em,
            fn_rotulo_cartao(k.id) AS cartao,
            COALESCE(( SELECT sum(p.valor) AS sum
                   FROM parcelas_cartao p
                  WHERE p.fatura_id = f.id), 0::numeric) AS previsto,
            COALESCE(( SELECT sum(l.valor) AS sum
                   FROM lancamentos l
                  WHERE l.fatura_id = f.id AND l.status = 'efetivado'::status_lancamento), 0::numeric) AS pago
           FROM faturas f
             JOIN cartoes k ON k.id = f.cartao_id
        )
 SELECT id,
    casa_id,
    cartao_id,
    competencia,
    data_fechamento,
    data_vencimento,
    valor_informado,
    criado_em,
    cartao,
    previsto,
    pago,
    COALESCE(valor_informado, previsto) AS valor,
    valor_informado - previsto AS diferenca_nao_lancada,
    GREATEST(0::numeric, COALESCE(valor_informado, previsto) - pago) AS falta_pagar,
    GREATEST(0::numeric, pago - COALESCE(valor_informado, previsto)) AS pago_a_maior,
        CASE
            WHEN COALESCE(valor_informado, previsto) <= 0::numeric THEN 'sem_valor'::text
            WHEN (COALESCE(valor_informado, previsto) - pago) <= 0::numeric THEN 'paga'::text
            WHEN fn_hoje() < data_fechamento THEN 'aberta'::text
            WHEN fn_hoje() > data_vencimento THEN 'vencida'::text
            WHEN pago > 0::numeric THEN 'parcial'::text
            ELSE 'fechada'::text
        END AS situacao
   FROM base b;

create or replace view vw_limite_cartoes with (security_invoker = true) as
 SELECT k.id,
    k.casa_id,
    k.nome,
    k.limite,
    COALESCE(sum(f.falta_pagar), 0::numeric) AS usado,
    k.limite - COALESCE(sum(f.falta_pagar), 0::numeric) AS disponivel,
    round(100::numeric * COALESCE(sum(f.falta_pagar), 0::numeric) / NULLIF(k.limite, 0::numeric), 1) AS pct_usado,
    fn_rotulo_cartao(k.id) AS rotulo
   FROM cartoes k
     LEFT JOIN vw_faturas f ON f.cartao_id = k.id
  GROUP BY k.id;

create or replace view vw_cartao_pessoa with (security_invoker = true) as
 SELECT i.casa_id,
    i.competencia,
    i.cartao_id,
    fn_rotulo_cartao(i.cartao_id) AS cartao,
    i.responsavel_id,
    pf.nome,
    m.cor,
    sum(i.valor) AS valor,
    count(DISTINCT i.compra_id) FILTER (WHERE i.valor > 0::numeric) AS compras
   FROM vw_consumo_itens i
     JOIN cartoes k ON k.id = i.cartao_id
     JOIN membros m ON m.casa_id = i.casa_id AND m.usuario_id = i.responsavel_id
     JOIN perfis pf ON pf.id = i.responsavel_id
  WHERE i.origem = 'cartao'::text
  GROUP BY i.casa_id, i.competencia, i.cartao_id, k.nome, i.responsavel_id, pf.nome, m.cor;

create or replace view vw_parcelas with (security_invoker = true) as
 SELECT p.id,
    p.casa_id,
    p.compra_id,
    p.numero,
    cc.num_parcelas,
    (p.numero || '/'::text) || cc.num_parcelas AS parcela_texto,
    p.valor,
    cc.valor_total,
    cc.data_compra,
    cc.descricao,
    cc.categoria_id,
    cat.nome AS categoria,
    cc.cartao_id,
    fn_rotulo_cartao(k.id) AS cartao,
    f.id AS fatura_id,
    f.competencia,
    f.data_vencimento,
    cc.responsavel_id,
    pf.nome AS responsavel,
    m.cor AS cor_responsavel,
    cc.num_parcelas - p.numero AS parcelas_restantes_depois
   FROM parcelas_cartao p
     JOIN compras_cartao cc ON cc.id = p.compra_id
     JOIN faturas f ON f.id = p.fatura_id
     JOIN cartoes k ON k.id = cc.cartao_id
     JOIN categorias cat ON cat.id = cc.categoria_id
     JOIN membros m ON m.casa_id = cc.casa_id AND m.usuario_id = cc.responsavel_id
     JOIN perfis pf ON pf.id = cc.responsavel_id;

-- Exportação: conta e cartão pelo rótulo (fn_gastos_itens já usa vw_parcelas.cartao).
create or replace function fn_movimentos_periodo(p_casa uuid, p_de date, p_ate date)
 RETURNS TABLE(grupo text, competencia date, data date, descricao text, categoria text, conta text, cartao text, parcela text, responsavel text, cor text, valor numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with l as (
    select l.*, fn_rotulo_conta(co.id) as n_origem, co.tipo as t_origem, fn_rotulo_conta(cd.id) as n_destino, cd.tipo as t_destino,
           cat.nome as n_categoria
    from lancamentos l
    left join contas co      on co.id  = l.conta_origem_id
    left join contas cd      on cd.id  = l.conta_destino_id
    left join categorias cat on cat.id = l.categoria_id
    where l.casa_id = p_casa and l.status = 'efetivado'
      and l.competencia between fn_mes(p_de) and fn_mes(p_ate)
  )
  select * from (
    select 'entrada', competencia, data, descricao, n_categoria, n_destino, null::text, null::text, null::text, null::text, valor
    from l where tipo = 'receita' and t_destino <> 'livre'
    union all
    select 'saida', competencia, data, descricao, n_categoria, n_origem, null, null, null, null, valor
    from l where tipo = 'despesa' and t_origem <> 'livre'
    union all
    select 'saida', v.competencia, v.data_compra, v.descricao, v.categoria, null, v.cartao, v.parcela_texto,
           v.responsavel, v.cor_responsavel, v.valor
    from vw_parcelas v
    where v.casa_id = p_casa and v.competencia between fn_mes(p_de) and fn_mes(p_ate)
    union all
    select 'divida', l.competencia, l.data, l.descricao || ' · ' || d.credor, null, l.n_origem, null, null, null, null, l.valor
    from l join dividas d on d.id = l.divida_id where l.tipo = 'pagamento_divida'
    union all
    select 'investimento', l.competencia, l.data, l.descricao || ' · ' || mt.nome, null,
           coalesce(l.n_origem, l.n_destino), null, null, null, null,
           case when l.tipo = 'aporte_meta' then l.valor else -l.valor end
    from l join metas mt on mt.id = l.meta_id where l.tipo in ('aporte_meta', 'resgate_meta')
    union all
    select 'investimento', competencia, data, descricao, null,
           case when t_destino = 'investimento' then n_destino else n_origem end, null, null, null, null,
           case when t_destino = 'investimento' then valor else -valor end
    from l where tipo = 'transferencia'
      and (t_destino = 'investimento') <> (t_origem = 'investimento')
    union all
    select 'livre', competencia, data, descricao, null,
           case when t_destino = 'livre' then n_destino else n_origem end, null, null, null, null,
           case when t_destino = 'livre' then valor else -valor end
    from l where tipo = 'transferencia' and (t_destino = 'livre') <> (t_origem = 'livre')
    union all
    select 'pagamento_fatura', l.competencia, l.data, l.descricao, null, l.n_origem, fn_rotulo_cartao(k.id), null, null, null, l.valor
    from l join faturas f on f.id = l.fatura_id join cartoes k on k.id = f.cartao_id where l.tipo = 'pagamento_fatura'
  ) x
  order by 2, 3, 1
$function$

;
