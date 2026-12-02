"use client";

import { useSearchParams } from "next/navigation";
import { Mensagem } from "@/components/ui";

/** Mostrado quando o /auth/confirm não conseguiu abrir a sessão pelo link do e-mail. */
export function AvisoLink() {
  const aviso = useSearchParams().get("aviso");
  if (aviso !== "link") return null;
  return (
    <div className="mb-4">
      <Mensagem tipo="erro">
        Esse link expirou, já foi usado ou foi aberto em outro navegador. Se era para trocar a senha, toque em
        “Esqueci minha senha”, peça um novo e abra o e-mail mais recente neste mesmo navegador. Se era para confirmar
        a conta, tente entrar: ela pode já estar confirmada.
      </Mensagem>
    </div>
  );
}
