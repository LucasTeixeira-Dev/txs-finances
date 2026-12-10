"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

/** Tabelas que, ao mudar, alteram algum número da tela. */
const TABELAS = [
  "lancamentos",
  "compras_cartao",
  "faturas",
  "recorrencias",
  "ajustes_mes",
  "orcamento_itens",
  "dividas",
  "movimentos_divida",
  "metas",
  "contas",
  "cartoes",
  "categorias",
  "membros",
] as const;

/**
 * "Como numa planilha": quando a outra pessoa lança algo, a tela se atualiza sozinha.
 * Escuta o Supabase Realtime (que respeita o RLS) e recarrega os dados do servidor.
 */
export function TempoReal({ casaId }: { casaId: string }) {
  const router = useRouter();
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const canal = supabase.channel(`casa:${casaId}`);

    for (const tabela of TABELAS) {
      canal.on(
        "postgres_changes",
        { event: "*", schema: "public", table: tabela, filter: `casa_id=eq.${casaId}` },
        () => {
          // Agrupa várias mudanças seguidas num único recarregamento.
          if (espera.current) clearTimeout(espera.current);
          espera.current = setTimeout(() => router.refresh(), 300);
        },
      );
    }
    canal.subscribe();

    return () => {
      if (espera.current) clearTimeout(espera.current);
      supabase.removeChannel(canal);
    };
  }, [casaId, router]);

  return null;
}
