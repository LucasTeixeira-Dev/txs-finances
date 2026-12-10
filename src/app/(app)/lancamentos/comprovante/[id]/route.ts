import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { urlComprovante } from "@/lib/comprovantes";
import { getCasa } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /lancamentos/comprovante/{id}: abre o comprovante do lançamento.
 * Confere a sessão e a casa (RLS), gera uma URL assinada de 60 segundos e redireciona.
 * Nada é carregado antes do clique: a lista de lançamentos não baixa os arquivos.
 */
export async function GET(_request: NextRequest, { params }: RouteContext<"/lancamentos/comprovante/[id]">) {
  const casa = await getCasa(); // sessão validada aqui dentro (sem login → /login)
  const { id } = await params;
  const naoAchou = () => new NextResponse("Comprovante não encontrado.", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!z.uuid().safeParse(id).success) return naoAchou();

  const supabase = await createClient();
  const { data } = await supabase.from("lancamentos").select("comprovante_path").eq("casa_id", casa.id).eq("id", id).maybeSingle();
  if (!data?.comprovante_path) return naoAchou();
  const url = await urlComprovante(supabase, data.comprovante_path);
  if (!url) return naoAchou();
  return NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store" } });
}
