"use server";

import { revalidatePath } from "next/cache";
import { getCasa } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";

/** "Não mostrar mais" / "Mostrar de novo": vale para a carteira toda, em qualquer aparelho (fn_ocultar_primeiros_passos). */
export async function ocultarPrimeirosPassos(ocultar: boolean): Promise<void> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const supabase = await createClient();
  const { error } = await supabase.rpc("fn_ocultar_primeiros_passos", { p_casa: casa.id, p_ocultar: ocultar });
  if (error) throw new Error("Não foi possível salvar. Tente de novo.");
  revalidatePath("/", "layout");
}
