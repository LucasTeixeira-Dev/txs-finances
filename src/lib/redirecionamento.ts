/**
 * Destino seguro depois do login/confirmação: só caminhos do próprio site.
 * Não basta olhar se começa com "/": "/\evil.com" vira "https://evil.com" no navegador.
 * Por isso monta a URL e confere se a origem continua a mesma.
 */
export function destinoSeguro(next: string | null | undefined, origem: string, padrao = "/painel"): URL {
  const seguro = new URL(padrao, origem);
  if (!next || !next.startsWith("/")) return seguro;
  try {
    const url = new URL(next, origem);
    return url.origin === seguro.origin ? url : seguro;
  } catch {
    return seguro;
  }
}
