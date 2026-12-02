import { getEnv } from "@/lib/env";
import { segredoConfere } from "@/lib/manter-ativo";

/**
 * Keep-alive: o cron diário da Vercel (vercel.json) chama esta rota para o Supabase
 * grátis não pausar depois de 7 dias sem uso.
 * Só responde com o segredo CRON_SECRET (a Vercel manda sozinha). Usa a chave publishable
 * e chama fn_ping(), que só devolve a hora do banco: nenhum dado é lido.
 */
export async function GET(request: Request) {
  if (!segredoConfere(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const { supabaseUrl, supabaseKey } = getEnv();
  const resposta = await fetch(`${supabaseUrl}/rest/v1/rpc/fn_ping`, {
    method: "POST",
    headers: { apikey: supabaseKey, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
  });

  if (!resposta.ok) {
    console.error("manter-ativo: o Supabase respondeu", resposta.status);
    return Response.json({ ok: false }, { status: 502 });
  }
  return Response.json({ ok: true, banco: await resposta.json() });
}
