/**
 * Reconciliacao entre a ordem persistida e o catalogo de widgets.
 *
 * Isolado do store de proposito: e a unica parte da persistencia que tem
 * regra de negocio, e regra de negocio se testa sem subir React nem
 * `localStorage`.
 *
 * O estado persistido e um array de ids na ordem, nunca coordenadas. Ordem
 * sobrevive a mudanca de breakpoint, a troca de geometria dos slots e a
 * qualquer redesenho do bento; coordenada nao sobrevive a nada disso.
 */

/**
 * Ordem final dos widgets, a partir do que veio do armazenamento.
 *
 * Duas regras, das quais depende a compatibilidade entre versoes:
 *
 * - **id ausente do catalogo e descartado** — widget removido do produto nao
 *   pode deixar um buraco no grid de quem ja usava a versao anterior;
 * - **widget novo entra ao final** — quem atualiza recebe o widget novo sem
 *   perder a ordem que montou.
 *
 * Ids repetidos no persistido ficam so na primeira ocorrencia: dois slots com
 * o mesmo id renderizariam o mesmo widget duas vezes e o dnd-kit perderia a
 * identidade do item arrastado.
 */
export function resolveOrder(
  persisted: readonly string[] | undefined,
  catalog: readonly string[],
): string[] {
  const known = new Set(catalog);
  const seen = new Set<string>();
  const order: string[] = [];

  for (const id of persisted ?? []) {
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }

  for (const id of catalog) {
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }

  return order;
}
