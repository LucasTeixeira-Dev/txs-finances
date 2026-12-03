"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { telaComMes } from "./menu";

const CHAVE = "txs-mes";
const VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;
const semAssinatura = () => () => {};

/**
 * Mês escolhido no seletor (◀ ▶), para os links do menu e das sub-abas não voltarem ao mês atual.
 * Numa tela com mês vale o ?mes da URL (sem ?mes = mês atual). Fora delas (Dívidas, Configurações…)
 * vale o último mês escolhido nesta aba do navegador.
 */
export function useMesEscolhido(): string | null {
  const caminho = usePathname();
  const daUrl = useSearchParams().get("mes");
  const naUrl = daUrl && VALIDO.test(daUrl) ? daUrl : null;
  const naTela = telaComMes(caminho);
  const guardado = useSyncExternalStore(semAssinatura, () => sessionStorage.getItem(CHAVE), () => null);

  useEffect(() => {
    if (!naTela) return;
    if (naUrl) sessionStorage.setItem(CHAVE, naUrl);
    else sessionStorage.removeItem(CHAVE);
  }, [naTela, naUrl]);

  if (naTela) return naUrl;
  return guardado && VALIDO.test(guardado) ? guardado : null;
}
