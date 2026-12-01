-- TxS Finances • Migration 0006 • Contas fixas, contas mensais e entrada mensal (etapa 3)
--
-- 1) fn_reajustar_recorrencia: "novo valor a partir de [mês]". O valor previsto de uma recorrência vale
--    para todos os meses em que ela aparece (C14); para não reescrever o passado, a versão antiga é
--    encerrada no mês anterior e uma nova começa no mês escolhido. Tudo numa transação.
-- 2) Remover (fim_mes) ou mudar o início (inicio_mes) não pode deixar pagamento "órfão", isto é,
--    pago num mês em que a recorrência não aparece mais.
--
-- Mensagens com errcode P0001: o app mostra o texto direto para o usuário.

-- 1) Novo valor a partir de um mês ------------------------------------------------------------
create or replace function fn_reajustar_recorrencia(p_recorrencia uuid, p_mes date, p_valor numeric)
returns uuid
language plpgsql set search_path = public, pg_temp as $$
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
  if f.natureza <> 'fixa' then
    raise exception 'Só contas fixas e rendas fixas têm valor previsto. A conta mensal usa o último valor pago.';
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
end $$;

revoke execute on function fn_reajustar_recorrencia(uuid, date, numeric) from public, anon;
grant  execute on function fn_reajustar_recorrencia(uuid, date, numeric) to authenticated;

-- 2) Período da recorrência não deixa pagamento órfão -------------------------------------------
create or replace function tg_recorrencia_periodo() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if exists (
    select 1 from (
      select l.competencia as mes from lancamentos l
      where l.recorrencia_id = new.id and l.status <> 'cancelado'
      union all
      select c.recorrencia_mes from compras_cartao c where c.recorrencia_id = new.id
    ) p
    where p.mes < new.inicio_mes or (new.fim_mes is not null and p.mes > new.fim_mes)
  ) then
    raise exception 'Esta conta já tem pagamento fora desse período. Escolha um período que inclua os meses já pagos.';
  end if;
  return new;
end $$;
create trigger recorrencia_periodo before update of inicio_mes, fim_mes on recorrencias
  for each row execute function tg_recorrencia_periodo();

revoke execute on function tg_recorrencia_periodo() from public, anon, authenticated;
