/** Roda fn em cada item, no máximo `tamanho` por vez, mantendo a ordem do resultado. */
export async function emLotes<T, R>(itens: T[], tamanho: number, fn: (item: T) => PromiseLike<R>): Promise<R[]> {
  const saida: R[] = [];
  for (let i = 0; i < itens.length; i += tamanho) saida.push(...(await Promise.all(itens.slice(i, i + tamanho).map(fn))));
  return saida;
}
