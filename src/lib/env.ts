/**
 * Variáveis públicas do Supabase (definidas em .env.local; veja .env.example).
 * A chave publishable/anon é pública por design: quem protege os dados é o RLS.
 * NUNCA coloque a service_role key aqui nem em variável NEXT_PUBLIC_*.
 */
function obrigatoria(nome: string, valor: string | undefined): string {
  if (!valor) {
    throw new Error(`Variável de ambiente ausente: ${nome}. Copie .env.example para .env.local e preencha.`);
  }
  return valor;
}

/** Lida sob demanda (e não na importação) para não quebrar o build sem .env. */
export function getEnv() {
  return {
    supabaseUrl: obrigatoria("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
    supabaseKey: obrigatoria(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}
