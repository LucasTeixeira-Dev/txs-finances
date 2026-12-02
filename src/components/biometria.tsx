"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Botao, Mensagem } from "@/components/ui";
import { dataCurta, mensagemBiometria, temSuporteBiometria } from "@/lib/biometria";
import { createClient } from "@/lib/supabase/client";

const nada = () => () => {};

/** Hook: o aparelho sabe usar passkey? (falso no servidor, para não haver diferença na hidratação) */
export function useSuporteBiometria() {
  return useSyncExternalStore(nada, temSuporteBiometria, () => false);
}

export function IconeDigital() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="mr-2 size-5">
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M2 16h.01" />
      <path d="M21.8 16c.2-2 .131-5.354 0-6" />
      <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <path d="M8.65 22c.21-.66.45-1.32.57-2" />
      <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </svg>
  );
}

/** "Entrar com biometria": o aparelho mostra as contas que têm passkey e pede a digital/rosto. */
export function EntrarComBiometria() {
  const suporte = useSuporteBiometria();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);

  if (!suporte) return null;

  async function entrar() {
    setErro(null);
    setPendente(true);
    const { data, error } = await createClient().auth.signInWithPasskey();
    if (error || !data?.session) {
      setErro(mensagemBiometria(error));
      setPendente(false);
      return;
    }
    router.replace("/painel"); // a sessão nova já está nos cookies, então o servidor a enxerga
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <Botao type="button" variante="secundario" onClick={entrar} disabled={pendente}>
        <IconeDigital />
        {pendente ? "Aguardando a biometria…" : "Entrar com biometria"}
      </Botao>
      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
    </div>
  );
}


type Aparelho = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };

/** Perfil: cadastrar este aparelho para entrar com biometria e ver/remover os já cadastrados. */
export function GerenciarBiometria() {
  const suporte = useSuporteBiometria();
  const [aparelhos, setAparelhos] = useState<Aparelho[] | null>(null);
  const [retorno, setRetorno] = useState<{ erro?: string; ok?: string } | null>(null);
  const [pendente, setPendente] = useState(false);

  async function carregar() {
    const { data, error } = await createClient().auth.passkey.list();
    if (error) {
      setAparelhos([]);
      if (error.code === "passkey_disabled") setRetorno({ erro: mensagemBiometria(error) ?? undefined });
      return;
    }
    setAparelhos(data ?? []);
  }

  useEffect(() => {
    let ativo = true;
    createClient().auth.passkey.list().then(({ data, error }) => {
      if (!ativo) return;
      setAparelhos(error ? [] : (data ?? []));
      if (error?.code === "passkey_disabled") setRetorno({ erro: mensagemBiometria(error) ?? undefined });
    });
    return () => { ativo = false; };
  }, []);

  async function ativar() {
    setRetorno(null);
    setPendente(true);
    const { error } = await createClient().auth.registerPasskey();
    setPendente(false);
    if (error) {
      const msg = mensagemBiometria(error);
      if (msg) setRetorno({ erro: msg });
      return;
    }
    setRetorno({ ok: "Pronto! Na próxima vez, toque em \"Entrar com biometria\" no login." });
    await carregar();
  }

  async function remover(a: Aparelho) {
    if (!window.confirm(`Remover "${a.friendly_name ?? "este aparelho"}"? Ele deixa de entrar com biometria.`)) return;
    setRetorno(null);
    setPendente(true);
    const { error } = await createClient().auth.passkey.delete({ passkeyId: a.id });
    setPendente(false);
    if (error) {
      setRetorno({ erro: "Não foi possível remover agora. Tente de novo." });
      return;
    }
    setRetorno({ ok: "Aparelho removido." });
    await carregar();
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-zinc-600 dark:text-zinc-400">
        Entre com a digital, o rosto ou o PIN do aparelho, sem digitar a senha. A sua biometria não sai do aparelho: o app
        só recebe a confirmação. A senha continua valendo.
      </p>

      {aparelhos === null ? (
        <p className="text-zinc-500">Carregando…</p>
      ) : aparelhos.length > 0 && (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {aparelhos.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="flex flex-col">
                <span className="font-medium">{a.friendly_name ?? "Aparelho"}</span>
                <span className="text-xs text-zinc-500">
                  Cadastrado em {dataCurta(a.created_at)}{a.last_used_at ? ` · último uso em ${dataCurta(a.last_used_at)}` : ""}
                </span>
              </span>
              <button type="button" onClick={() => remover(a)} disabled={pendente}
                className="text-sm text-red-700 hover:underline disabled:opacity-50 dark:text-red-400">Remover</button>
            </li>
          ))}
        </ul>
      )}

      {suporte ? (
        <Botao type="button" variante="secundario" onClick={ativar} disabled={pendente} className="self-start">
          <IconeDigital />
          {pendente ? "Aguardando a biometria…" : "Ativar neste aparelho"}
        </Botao>
      ) : (
        <p className="text-zinc-500">Este navegador não aceita biometria. Abra o app pelo endereço https no celular ou no computador.</p>
      )}

      {retorno?.erro && <Mensagem tipo="erro">{retorno.erro}</Mensagem>}
      {retorno?.ok && <Mensagem tipo="ok">{retorno.ok}</Mensagem>}
    </div>
  );
}
