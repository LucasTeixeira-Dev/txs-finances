/**
 * Gráficos do Painel e da exportação. Tudo aqui é puro (sem React, sem banco): os mesmos dados viram
 * barras em HTML na tela e um desenho vetorial (Desenho) no PDF e na imagem do xlsx.
 * Nada é recalculado: os valores vêm prontos das funções do banco (C12b, C16, C20, C22, C23).
 *
 * Cores (validadas com o validador de paleta, claro e escuro): série 1 = verde da marca, série 2 = laranja.
 * O laranja fica abaixo de 3:1 no fundo claro, por isso todo gráfico tem legenda escrita e a tabela.
 */

import { brl } from "@/lib/format";

// ---------------------------------------------------------------- cores (claro; a tela usa variáveis CSS)

export const CORES = {
  serie1: "#047857",
  serie2: "#f47230",
  texto: "#18181b",
  texto2: "#71717a",
  grade: "#e7e7e7",
  base: "#c2c2c2",
  trilho: "#e4e4e7",
  critico: "#dc3c3d",
} as const;
export type CorToken = keyof typeof CORES;

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
/** Rótulo do eixo: 0 · 500 · 1,5 mil · 10 mil · 1,2 mi */
export function rotuloEixo(v: number): string {
  return compacto.format(v);
}

/** Escala do eixo com números redondos (4 a 5 marcas). */
export function escala(maximo: number): { topo: number; marcas: number[] } {
  if (!(maximo > 0)) return { topo: 1, marcas: [0] };
  const bruto = maximo / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / pot;
  const passo = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pot;
  const topo = Math.ceil(maximo / passo) * passo;
  const marcas: number[] = [];
  for (let v = 0; v <= topo + passo / 2; v += passo) marcas.push(Math.round(v * 100) / 100);
  return { topo, marcas };
}

// ---------------------------------------------------------------- dados prontos para desenhar

/** Uma linha "nome · barra · valor" (medidor). Sem limite, a barra é relativa ao maior da lista. */
export type Medidor = {
  nome: string;
  valor: number;
  /** planejado/disponível; null = só comparação entre as linhas */
  limite: number | null;
  /** cor própria (ex.: a cor fixa de quem usou o cartão) */
  cor?: string;
  /** % da barra preenchida (0–100) */
  pct: number;
  estourou: boolean;
  /** texto à direita, já formatado */
  rotulo: string;
};

export function medidores(itens: { nome: string; valor: number; limite?: number | null; cor?: string; extra?: string }[]): Medidor[] {
  const maior = Math.max(0, ...itens.map((i) => i.valor));
  return itens.map((i) => {
    const limite = i.limite ?? null;
    const base = limite ?? maior;
    const estourou = limite !== null && i.valor > limite;
    const pct = base > 0 ? Math.min(100, (Math.max(0, i.valor) / base) * 100) : i.valor > 0 ? 100 : 0;
    let rotulo = limite !== null
      ? limite > 0 ? `${brl(i.valor)} de ${brl(limite)}` : `${brl(i.valor)} · sem planejamento`
      : brl(i.valor);
    if (estourou && limite! > 0) rotulo += ` · estourou ${brl(i.valor - limite!)}`;
    if (i.extra) rotulo += ` · ${i.extra}`;
    return { nome: i.nome, valor: i.valor, limite, cor: i.cor, pct, estourou, rotulo };
  });
}

/** Junta o que passar de `max` linhas em "Outras" (a soma), para o gráfico não virar lista infinita. */
export function agruparOutras<T extends { nome: string; valor: number; limite?: number | null }>(itens: T[], max = 7): T[] {
  if (itens.length <= max) return itens;
  const resto = itens.slice(max - 1);
  const soma = (f: (i: T) => number) => resto.reduce((t, i) => t + f(i), 0);
  return [...itens.slice(0, max - 1), {
    ...resto[0], nome: `Outras (${resto.length})`, valor: soma((i) => i.valor), limite: soma((i) => i.limite ?? 0), cor: undefined,
  } as T];
}

export type MesColunas = { rotulo: string; renda: number; saidas: number };

/** Um mês do gráfico de duas séries das telas (a = primeira série, b = segunda), na mesma escala. */
export type ColunaDupla = { rotulo: string; a: number; b: number };

// ---------------------------------------------------------------- desenho vetorial (PDF e PNG)

export type Elemento =
  | { t: "rect"; x: number; y: number; w: number; h: number; cor: CorToken | string; raio?: number }
  | { t: "texto"; x: number; y: number; texto: string; cor: CorToken | string; tam: number; ancora?: "start" | "middle" | "end"; negrito?: boolean }
  | { t: "linha"; x1: number; y1: number; x2: number; y2: number; cor: CorToken | string };

export type Desenho = { largura: number; altura: number; titulo: string; elementos: Elemento[] };

export function corReal(c: CorToken | string): string {
  return c in CORES ? CORES[c as CorToken] : c;
}

/** Barra que cresce de baixo: ponta de cima arredondada (4px), base reta. */
function coluna(x: number, yTopo: number, w: number, h: number, cor: CorToken): Elemento[] {
  if (h <= 0) return [];
  if (h < 4) return [{ t: "rect", x, y: yTopo, w, h, cor }];
  return [
    { t: "rect", x, y: yTopo, w, h, cor, raio: 4 },
    { t: "rect", x, y: yTopo + h - 4, w, h: 4, cor },
  ];
}

function legenda(series: { nome: string; cor: CorToken }[], y: number): Elemento[] {
  const el: Elemento[] = [];
  let x = 0;
  for (const s of series) {
    el.push({ t: "rect", x, y: y - 9, w: 10, h: 10, cor: s.cor, raio: 2 });
    el.push({ t: "texto", x: x + 14, y, texto: s.nome, cor: "texto2", tam: 11 });
    x += 22 + s.nome.length * 6.5;
  }
  return el;
}

/** Colunas agrupadas: renda × saídas por mês, uma escala só. */
export function desenharColunas(titulo: string, meses: MesColunas[], largura = 640, altura = 260): Desenho {
  const el: Elemento[] = [
    { t: "texto", x: 0, y: 14, texto: titulo, cor: "texto", tam: 13, negrito: true },
    ...legenda([{ nome: "Renda", cor: "serie1" }, { nome: "Saídas", cor: "serie2" }], 34),
  ];
  const esq = 52, topoPlot = 48, baixo = altura - 24, dir = largura - 4;
  const { topo, marcas } = escala(Math.max(0, ...meses.flatMap((m) => [m.renda, m.saidas])));
  const y = (v: number) => baixo - (Math.max(0, v) / topo) * (baixo - topoPlot);
  for (const v of marcas) {
    el.push({ t: "linha", x1: esq, y1: y(v), x2: dir, y2: y(v), cor: v === 0 ? "base" : "grade" });
    el.push({ t: "texto", x: esq - 6, y: y(v) + 4, texto: rotuloEixo(v), cor: "texto2", tam: 10, ancora: "end" });
  }
  const faixa = (dir - esq) / Math.max(1, meses.length);
  const w = Math.max(3, Math.min(24, (faixa - 10) / 2 - 1));
  meses.forEach((m, i) => {
    const centro = esq + faixa * i + faixa / 2;
    el.push(...coluna(centro - w - 1, y(m.renda), w, baixo - y(m.renda), "serie1"));
    el.push(...coluna(centro + 1, y(m.saidas), w, baixo - y(m.saidas), "serie2"));
    el.push({ t: "texto", x: centro, y: baixo + 16, texto: m.rotulo, cor: "texto2", tam: 10, ancora: "middle" });
  });
  return { largura, altura, titulo, elementos: el };
}

/** Lista de medidores: nome e valor em cima, barra fina (8px, pontas redondas) embaixo. */
export function desenharMedidores(titulo: string, lista: Medidor[], largura = 640): Desenho {
  const el: Elemento[] = [{ t: "texto", x: 0, y: 14, texto: titulo, cor: "texto", tam: 13, negrito: true }];
  const linha = 38;
  lista.forEach((m, i) => {
    const y0 = 30 + i * linha;
    el.push({ t: "texto", x: 0, y: y0 + 11, texto: m.nome, cor: "texto", tam: 11 });
    el.push({ t: "texto", x: largura, y: y0 + 11, texto: m.rotulo, cor: m.estourou ? "critico" : "texto2", tam: 10, ancora: "end" });
    el.push({ t: "rect", x: 0, y: y0 + 18, w: largura, h: 8, cor: "trilho", raio: 4 });
    const w = (m.pct / 100) * largura;
    if (w > 0) el.push({ t: "rect", x: 0, y: y0 + 18, w: Math.max(8, w), h: 8, cor: m.estourou ? "critico" : (m.cor ?? "serie1"), raio: 4 });
  });
  if (lista.length === 0) el.push({ t: "texto", x: 0, y: 44, texto: "Nada no período.", cor: "texto2", tam: 11 });
  return { largura, altura: 30 + Math.max(1, lista.length) * linha, titulo, elementos: el };
}

/** O desenho como SVG em texto (vira PNG para o xlsx). */
export function svgTexto(d: Desenho, fonte = "Geist"): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const partes = d.elementos.map((e) => {
    if (e.t === "rect") return `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.raio ?? 0}" fill="${corReal(e.cor)}"/>`;
    if (e.t === "linha") return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="${corReal(e.cor)}" stroke-width="1"/>`;
    return `<text x="${e.x}" y="${e.y}" font-size="${e.tam}" font-family="${fonte}" font-weight="${e.negrito ? 600 : 400}" `
      + `text-anchor="${e.ancora ?? "start"}" fill="${corReal(e.cor)}">${esc(e.texto)}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.largura + 16}" height="${d.altura + 8}" viewBox="-8 -4 ${d.largura + 16} ${d.altura + 8}">`
    + `<rect x="-8" y="-4" width="${d.largura + 16}" height="${d.altura + 8}" fill="#ffffff"/>${partes.join("")}</svg>`;
}
