import "server-only";
import { Document, Line, Page, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Coluna, Secao, Tabela } from "@/lib/exportacao";
import { brl, dataBR, nomeMes, pct } from "@/lib/format";
import { corReal, type Desenho } from "@/lib/graficos";

/** RF25 · pdf: cada filtro vira uma seção, com cabeçalho TxS Finances, período e data de geração. */

const estilos = StyleSheet.create({
  pagina: { padding: 28, fontSize: 8, fontFamily: "Helvetica", color: "#18181b" },
  topo: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#047857", paddingBottom: 6, marginBottom: 10 },
  marca: { fontSize: 14, fontFamily: "Helvetica-Bold", color: "#047857" },
  meta: { fontSize: 8, color: "#52525b", textAlign: "right" },
  secao: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  subtitulo: { fontSize: 9, fontFamily: "Helvetica-Bold", marginTop: 6, marginBottom: 4, color: "#3f3f46" },
  linha: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#e4e4e7", paddingVertical: 3 },
  cabecalho: { flexDirection: "row", backgroundColor: "#047857", color: "#ffffff", paddingVertical: 4, fontFamily: "Helvetica-Bold" },
  total: { fontFamily: "Helvetica-Bold" },
  vazio: { color: "#71717a", fontStyle: "italic", marginVertical: 4 },
  rodape: { position: "absolute", bottom: 14, left: 28, right: 28, fontSize: 7, color: "#a1a1aa", textAlign: "center" },
});

const NUMERICOS = new Set<Coluna["tipo"]>(["moeda", "pct", "inteiro", "decimal"]);

function texto(col: Coluna, valor: string | number | null): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  switch (col.tipo) {
    case "moeda": return brl(valor);
    case "pct": return pct(valor);
    case "decimal": return Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    case "data": return dataBR(String(valor));
    case "mes": return /^\d{4}-\d{2}/.test(String(valor)) ? nomeMes(String(valor)) : String(valor);
    default: return String(valor);
  }
}

function TabelaPdf({ t }: { t: Tabela }) {
  const peso = (c: Coluna) => c.largura ?? 13;
  return (
    <View wrap>
      {t.subtitulo && <Text style={estilos.subtitulo}>{t.subtitulo}</Text>}
      <View style={estilos.cabecalho} fixed>
        {t.colunas.map((c) => (
          <Text key={c.chave} style={{ flex: peso(c), paddingHorizontal: 3, textAlign: NUMERICOS.has(c.tipo) ? "right" : "left" }}>{c.rotulo}</Text>
        ))}
      </View>
      {t.linhas.length === 0 && <Text style={estilos.vazio}>Nada no período.</Text>}
      {t.linhas.map((linha, i) => {
        const total = t.chaveTotal && linha[t.chaveTotal] === "TOTAL";
        return (
          <View key={i} style={[estilos.linha, total ? estilos.total : {}]} wrap={false}>
            {t.colunas.map((c) => {
              const cor = t.colunaCor === c.chave && typeof linha.cor === "string" ? linha.cor : undefined;
              return (
                <Text key={c.chave} style={{
                  flex: peso(c), paddingHorizontal: 3, textAlign: NUMERICOS.has(c.tipo) ? "right" : "left",
                  ...(cor ? { color: cor, fontFamily: "Helvetica-Bold" } : {}),
                }}>
                  {texto(c, linha[c.chave])}
                </Text>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

/** Gráfico vetorial (mesmo desenho da imagem do xlsx), em largura fixa na página. */
function GraficoPdf({ d, largura = 560 }: { d: Desenho; largura?: number }) {
  const w = d.largura + 16, h = d.altura + 8;
  return (
    <View wrap={false} style={{ marginBottom: 14 }}>
      <Svg width={largura} height={(h * largura) / w} viewBox={`-8 -4 ${w} ${h}`}>
        {d.elementos.map((e, i) => {
          if (e.t === "rect") return <Rect key={i} x={e.x} y={e.y} width={e.w} height={e.h} rx={e.raio ?? 0} fill={corReal(e.cor)} />;
          if (e.t === "linha") return <Line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={corReal(e.cor)} strokeWidth={1} />;
          return (
            <Text key={i} x={e.x} y={e.y} fill={corReal(e.cor)} textAnchor={e.ancora ?? "start"}
              style={{ fontSize: e.tam, fontFamily: e.negrito ? "Helvetica-Bold" : "Helvetica" }}>
              {e.texto}
            </Text>
          );
        })}
      </Svg>
    </View>
  );
}

function Relatorio({ secoes, periodo, geradoEm }: { secoes: Secao[]; periodo: string; geradoEm: string }) {
  return (
    <Document title={`TxS Finances · ${periodo}`} author="TxS Finances" language="pt-BR">
      {secoes.map((s) => (
        <Page key={s.id} size="A4" orientation="landscape" style={estilos.pagina}>
          <View style={estilos.topo} fixed>
            <Text style={estilos.marca}>TxS Finances</Text>
            <View>
              <Text style={estilos.meta}>Período: {periodo}</Text>
              <Text style={estilos.meta}>Gerado em {geradoEm}</Text>
            </View>
          </View>
          <Text style={estilos.secao}>{s.titulo}</Text>
          {s.graficos?.map((d, i) => <GraficoPdf key={`g${i}`} d={d} />)}
          {s.tabelas.map((t, i) => <TabelaPdf key={i} t={t} />)}
          <Text style={estilos.rodape} fixed render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </Page>
      ))}
    </Document>
  );
}

export async function gerarPdf(secoes: Secao[], periodo: string, geradoEm: string): Promise<Buffer> {
  return renderToBuffer(<Relatorio secoes={secoes} periodo={periodo} geradoEm={geradoEm} />);
}
