"use client";

import { useActionState, useState } from "react";
import { EntrarComBiometria } from "@/components/biometria";
import { CampoSenha, CampoSenhaNova } from "@/components/senha";
import { Botao, Campo, Mensagem } from "@/components/ui";
import { criarConta, entrar, pedirRecuperacao, type EstadoLogin } from "./actions";

type Modo = "entrar" | "criar" | "recuperar";

const BOTAO: Record<Modo, string> = { entrar: "Entrar", criar: "Criar conta", recuperar: "Enviar link" };

export function FormularioLogin() {
  const [modo, setModo] = useState<Modo>("entrar");
  const [estadoEntrar, acaoEntrar, entrando] = useActionState<EstadoLogin, FormData>(entrar, undefined);
  const [estadoCriar, acaoCriar, criando] = useActionState<EstadoLogin, FormData>(criarConta, undefined);
  const [estadoRecuperar, acaoRecuperar, enviando] = useActionState<EstadoLogin, FormData>(pedirRecuperacao, undefined);

  const estado = { entrar: estadoEntrar, criar: estadoCriar, recuperar: estadoRecuperar }[modo];
  const acao = { entrar: acaoEntrar, criar: acaoCriar, recuperar: acaoRecuperar }[modo];
  const pendente = entrando || criando || enviando;
  const link = "text-sm text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400";

  return (
    <form action={acao} className="flex flex-col gap-4">
      {modo === "recuperar" && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Informe o e-mail da sua conta. Enviaremos um link para você criar uma senha nova.
          Abra o link <strong>neste mesmo navegador</strong> e use sempre o e-mail mais recente.
        </p>
      )}
      {modo === "criar" && (
        <Campo rotulo="Nome completo" id="nome" name="nome" autoComplete="name" minLength={2} maxLength={80} required />
      )}
      <Campo rotulo="E-mail" id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" required />

      {modo === "entrar" && (
        <CampoSenha rotulo="Senha" id="senha" name="senha" autoComplete="current-password" required />
      )}
      {modo === "criar" && <CampoSenhaNova id="senha-nova" />}

      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}

      <Botao type="submit" disabled={pendente}>{pendente ? "Aguarde…" : BOTAO[modo]}</Botao>
      {modo === "entrar" && <EntrarComBiometria />}

      {modo === "entrar" ? (
        <div className="flex flex-col items-center gap-2">
          <button type="button" onClick={() => setModo("recuperar")} className={link}>Esqueci minha senha</button>
          <button type="button" onClick={() => setModo("criar")} className={link}>Primeiro acesso? Criar conta</button>
        </div>
      ) : (
        <button type="button" onClick={() => setModo("entrar")} className={link}>Já tenho conta. Entrar</button>
      )}
    </form>
  );
}
