-- =============================================================================
-- TxS Finances • Primeiros passos (RF05): "Não mostrar mais" no Painel
-- Guarda na carteira quando o card de primeiros passos foi escondido, para valer em todos os aparelhos
-- e para as duas pessoas. Qualquer membro pode esconder ou mostrar de novo (a casa em si continua
-- editável só pelo admin, e só o nome): por isso a mudança passa por uma função que confere o acesso.
-- =============================================================================
alter table casas add column primeiros_passos_ocultos_em timestamptz;

create or replace function fn_ocultar_primeiros_passos(p_casa uuid, p_ocultar boolean default true) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not eh_membro(p_casa) then
    raise exception 'Você não participa desta carteira.' using errcode = '42501';
  end if;
  update casas set primeiros_passos_ocultos_em = case when p_ocultar then now() end where id = p_casa;
end $$;

revoke execute on function fn_ocultar_primeiros_passos(uuid, boolean) from public, anon;
grant  execute on function fn_ocultar_primeiros_passos(uuid, boolean) to authenticated;
