import { brl } from "@/lib/format";
import { escala, rotuloEixo, type ColunaDupla, type MesColunas, type Medidor } from "@/lib/graficos";

/**
 * Gráficos da tela, em HTML/CSS: se ajustam a qualquer largura (celular ou computador) e seguem o modo escuro.
 * Os valores e a geometria vêm de src/lib/graficos.ts, o mesmo usado no PDF e no xlsx.
 * Identidade nunca só pela cor: cada barra tem o nome e o valor escritos, e há a tabela.
 */

const SERIE1 = "bg-emerald-700 dark:bg-emerald-500";
const SERIE2 = "bg-[#f47230] dark:bg-[#e76624]";
const CRITICO = "bg-[#dc3c3d]";

/** Lista "nome · valor" com uma barra fina embaixo (planejado × gasto, cartões por pessoa). */
export function ListaMedidores({ itens, vazio }: { itens: Medidor[]; vazio: string }) {
  if (itens.length === 0) return <p className="text-sm text-zinc-500">{vazio}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {itens.map((m) => (
        <li key={m.nome} className="flex flex-col gap-1 text-sm" title={`${m.nome}: ${m.rotulo}`}>
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="flex items-center gap-2 font-medium">
              {m.cor && <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: m.cor }} />}
              {m.nome}
            </span>
            <span className={`tabular-nums text-xs ${m.estourou ? "font-semibold text-red-700 dark:text-red-400" : "text-zinc-600 dark:text-zinc-400"}`}>
              {m.rotulo}
            </span>
          </span>
          <span className="block h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="img"
            aria-label={`${m.nome}: ${m.rotulo}`}>
            <span className={`block h-full rounded-full ${m.estourou ? CRITICO : m.cor ? "" : SERIE1}`}
              style={{ width: `${m.pct}%`, minWidth: m.pct > 0 ? 8 : 0, ...(m.cor && !m.estourou ? { backgroundColor: m.cor } : {}) }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Colunas agrupadas: renda × saídas por mês (Início). */
export function ColunasMeses({ meses }: { meses: MesColunas[] }) {
  return (
    <ColunasDuplas
      meses={meses.map((m) => ({ rotulo: m.rotulo, a: m.renda, b: m.saidas }))}
      series={["Renda", "Saídas"]}
      diferenca={{ rotulo: "Sobra", alertaSeNegativa: true }}
      vazio="Ainda não há renda nem saídas nestes meses."
    />
  );
}

type PropsColunas = {
  meses: ColunaDupla[];
  /** nomes das duas séries, na ordem das cores (1ª verde, 2ª laranja) */
  series: [string, string];
  vazio: string;
  /** coluna extra da tabela com a − b (ex.: Sobra, Falta); em vermelho quando negativa, se pedir */
  diferenca?: { rotulo: string; alertaSeNegativa?: boolean };
};

/**
 * Colunas agrupadas de duas séries por mês (planejado × feito, renda × saídas), uma escala só,
 * legenda em cima, o valor de cada mês ao passar o mouse e a tabela logo abaixo.
 */
export function ColunasDuplas({ meses, series: [nomeA, nomeB], vazio, diferenca }: PropsColunas) {
  if (!meses.some((m) => m.a !== 0 || m.b !== 0)) {
    return <p className="text-sm text-zinc-500">{vazio}</p>;
  }
  const { topo, marcas } = escala(Math.max(0, ...meses.flatMap((m) => [m.a, m.b])));
  const altura = (v: number) => `${(Math.max(0, v) / topo) * 100}%`;
  const dica = (m: ColunaDupla) =>
    `${m.rotulo}: ${nomeA.toLowerCase()} ${brl(m.a)} · ${nomeB.toLowerCase()} ${brl(m.b)}` +
    (diferenca ? ` · ${diferenca.rotulo.toLowerCase()} ${brl(m.a - m.b)}` : "");
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-4 text-xs text-zinc-600 dark:text-zinc-400" aria-hidden>
        <span className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${SERIE1}`} />{nomeA}</span>
        <span className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${SERIE2}`} />{nomeB}</span>
      </div>
      <div className="flex gap-2" role="img"
        aria-label={`${nomeA} e ${nomeB.toLowerCase()} de ${meses[0]?.rotulo ?? ""} a ${meses.at(-1)?.rotulo ?? ""}. Valores na tabela abaixo.`}>
        {/* eixo */}
        <div className="relative h-44 w-10 shrink-0 text-[10px] tabular-nums text-zinc-500">
          {marcas.map((v) => (
            <span key={v} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(v / topo) * 100}%` }}>
              {rotuloEixo(v)}
            </span>
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <div className="relative h-44">
            {marcas.map((v) => (
              <span key={v} aria-hidden className={`absolute inset-x-0 h-px ${v === 0 ? "bg-zinc-300 dark:bg-zinc-600" : "bg-zinc-200 dark:bg-zinc-800"}`}
                style={{ bottom: `${(v / topo) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end justify-around">
              {meses.map((m) => (
                <div key={m.rotulo} className="flex h-full items-end gap-0.5" title={dica(m)}>
                  <span className={`block w-3 rounded-t sm:w-5 ${SERIE1}`} style={{ height: altura(m.a) }} />
                  <span className={`block w-3 rounded-t sm:w-5 ${SERIE2}`} style={{ height: altura(m.b) }} />
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-around text-[11px] text-zinc-500" aria-hidden>
            {meses.map((m) => <span key={m.rotulo}>{m.rotulo}</span>)}
          </div>
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-600 dark:text-zinc-400">Ver em tabela</summary>
        <table className="mt-2 w-full text-right tabular-nums">
          <thead className="text-xs text-zinc-500">
            <tr>
              <th className="text-left font-medium">Mês</th><th className="font-medium">{nomeA}</th><th className="font-medium">{nomeB}</th>
              {diferenca && <th className="font-medium">{diferenca.rotulo}</th>}
            </tr>
          </thead>
          <tbody>
            {meses.map((m) => (
              <tr key={m.rotulo} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="py-1 text-left">{m.rotulo}</td><td>{brl(m.a)}</td><td>{brl(m.b)}</td>
                {diferenca && (
                  <td className={diferenca.alertaSeNegativa && m.a - m.b < 0 ? "text-red-700 dark:text-red-400" : ""}>{brl(m.a - m.b)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
