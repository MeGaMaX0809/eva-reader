/**
 * El formato en línea (cursivas, enlaces, notas) viaja como marcas numeradas:
 *   "Era <x1>muy</x1> tarde<x2/>."
 * Así el traductor puede moverlas, y al volver se comprueba que no falte ninguna.
 */
export type MarkerNode = string | { id: number; children: MarkerNode[] | null };

const MARKER = /<\s*(\/?)\s*x\s*(\d+)\s*(\/?)\s*>/gi;

/** Devuelve null si las marcas están mal anidadas, repetidas o sin cerrar. */
export function parseMarkers(text: string): MarkerNode[] | null {
  const root: MarkerNode[] = [];
  const stack: { id: number; children: MarkerNode[] }[] = [];
  const seen = new Set<number>();
  let last = 0;
  const top = () => stack.at(-1)?.children ?? root;
  for (const m of text.matchAll(MARKER)) {
    if (m.index > last) top().push(text.slice(last, m.index));
    last = m.index + m[0].length;
    const id = Number(m[2]);
    if (m[1]) {
      if (stack.pop()?.id !== id) return null;
      continue;
    }
    if (seen.has(id)) return null;
    seen.add(id);
    if (m[3]) top().push({ id, children: null });
    else {
      const node = { id, children: [] as MarkerNode[] };
      top().push(node);
      stack.push(node);
    }
  }
  if (stack.length) return null;
  if (last < text.length) root.push(text.slice(last));
  return root;
}

function hasText(nodes: MarkerNode[]): boolean {
  return nodes.some((n) => (typeof n === "string" ? n.trim() !== "" : !n.children || hasText(n.children)));
}

/** Lista ordenada de "marca:marca padre:tipo". Null si alguna marca quedó vacía: perdió su texto. */
function signature(nodes: MarkerNode[]): string | null {
  const out: string[] = [];
  const visit = (list: MarkerNode[], parent: number): boolean =>
    list.every((n) => {
      if (typeof n === "string") return true;
      out.push(`${n.id}:${parent}:${n.children ? 1 : 0}`);
      return !n.children || (hasText(n.children) && visit(n.children, n.id));
    });
  return visit(nodes, 0) ? out.sort().join("|") : null;
}

/** ¿Conserva la traducción exactamente las mismas marcas y la misma jerarquía que el original? */
export function matchesMarkers(source: string, translated: string): boolean {
  const a = parseMarkers(source);
  const b = parseMarkers(translated);
  if (!a || !b) return false;
  const translatedSignature = signature(b);
  return translatedSignature !== null && signature(a) === translatedSignature;
}
