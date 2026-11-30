import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Crie um por requisição: ele lê a sessão do cookie e respeita o RLS do usuário.
 */
export async function createClient() {
  // A biblioteca do Supabase usa Date.now() (validade do token). Com Cache Components,
  // io() tira o que vem depois da pré-renderização; numa requisição real resolve na hora.
  await io();
  const cookieStore = await cookies();
  const env = getEnv();

  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Chamado de um Server Component (não pode gravar cookie).
          // Sem problema: o proxy já renova a sessão a cada navegação.
        }
      },
    },
  });
}
