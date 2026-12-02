import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { destinoSeguro } from "@/lib/redirecionamento";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino do link de confirmação de e-mail do Supabase.
 * Aceita os dois formatos: ?code= (PKCE, padrão do @supabase/ssr) e ?token_hash=&type=.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // Só redireciona para caminhos do próprio site (evita open redirect).
  const next = destinoSeguro(searchParams.get("next"), origin);

  const supabase = await createClient();
  let ok = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  }

  // Link vencido, já usado ou aberto em outro navegador (sem o cookie do PKCE): o login explica o que fazer.
  return NextResponse.redirect(ok ? next : new URL("/login?aviso=link", origin));
}
