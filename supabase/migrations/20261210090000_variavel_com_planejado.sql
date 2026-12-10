-- Conta variável a pagar com valor planejado (ex.: luz, R$ 150 por mês): o planejado entra no Planejamento,
-- nas contas pendentes do Início e no Disponível para gastar; ao pagar, vale o valor real (C14: diferença =
-- real − planejado). Sem planejado (variáveis antigas), continua valendo o último valor pago.
-- A renda variável continua sem valor: só entra no planejado depois de recebida (prudência).

alter table recorrencias drop constraint ck_recorrencia_valor;
alter table recorrencias add constraint ck_recorrencia_valor check (
  case natureza when 'variavel' then tipo = 'despesa' or valor_previsto is null
                else valor_previsto is not null end
);

-- "Novo valor a partir de…" também para a variável a pagar (o planejado muda sem mexer nos meses anteriores)
CREATE OR REPLACE FUNCTION public.fn_reajustar_recorrencia(p_recorrencia uuid, p_mes date, p_valor numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  f      recorrencias%rowtype;
  v_mes  date := fn_mes(p_mes);
  v_nova uuid;
begin
  -- security invoker: o RLS garante que só a própria casa é encontrada
  select * into f from recorrencias where id = p_recorrencia;
  if not found then
    raise exception 'Conta não encontrada.';
  end if;
  if f.natureza = 'avulsa' or (f.natureza = 'variavel' and f.tipo = 'receita') then
    raise exception 'Só contas fixas, rendas fixas e contas variáveis a pagar mudam de valor a partir de um mês. Na avulsa, edite o valor; na renda variável, o valor é digitado ao receber.';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'Informe um valor maior que zero.';
  end if;
  if f.fim_mes is not null and v_mes > f.fim_mes then
    raise exception 'Esta conta já foi removida antes desse mês.';
  end if;

  -- A partir do primeiro mês: não há passado a preservar, então só troca o valor
  if v_mes <= f.inicio_mes then
    update recorrencias set valor_previsto = p_valor where id = f.id;
    return f.id;
  end if;

  -- Encerra a versão atual no mês anterior (tg_recorrencia_periodo barra se já houver pagamento depois)
  update recorrencias set fim_mes = (v_mes - interval '1 month')::date where id = f.id;
  insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento,
                            forma, conta_id, cartao_id, responsavel_id, inicio_mes, fim_mes)
  values (f.casa_id, f.descricao, f.tipo, f.natureza, f.categoria_id, p_valor, f.dia_vencimento,
          f.forma, f.conta_id, f.cartao_id, f.responsavel_id, v_mes, f.fim_mes)
  returning id into v_nova;
  return v_nova;
end $function$;
