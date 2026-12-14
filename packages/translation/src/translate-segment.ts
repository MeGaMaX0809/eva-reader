import { matchesMarkers, type Segment, type SegmentTranslation } from "@entrelineas/epub-core";
import type { TranslationSession } from "./engine";

/**
 * Traduce un párrafo sin perder su formato, del método que da mejor texto al más seguro:
 * 1. La frase completa con marcas numeradas.
 * 2. La frase completa con corchetes, que algunos traductores respetan mejor.
 * 3. Cada fragmento por separado: menos natural, pero el formato queda siempre intacto.
 */
export async function translateSegment(
  session: TranslationSession,
  segment: Pick<Segment, "source" | "runs" | "interchangeable">,
): Promise<SegmentTranslation> {
  const { source } = segment;
  const text = await session.translate(source);
  if (text.trim() && matchesMarkers(source, text)) return { text };

  // Los corchetes no llevan número: si el traductor cambia el orden, no se sabe cuál es cuál.
  if (segment.interchangeable && !/[[\]]/.test(source)) {
    const retry = fromBrackets(source, await session.translate(toBrackets(source)));
    if (matchesMarkers(source, retry)) return { text: retry };
  }

  const runs: string[] = [];
  for (const run of segment.runs) runs.push((await session.translate(run)).trim() || run);
  return { runs };
}

/** "Era <x1>muy</x1> tarde<x2/>" → "Era [muy] tarde[2]" */
function toBrackets(source: string): string {
  return source.replace(/<x(\d+)\/>/g, "[$1]").replace(/<x\d+>/g, "[").replace(/<\/x\d+>/g, "]");
}

function fromBrackets(source: string, translated: string): string {
  const empty = new Set([...source.matchAll(/<x(\d+)\/>/g)].map((m) => m[1]!));
  const pairs = [...source.matchAll(/<x(\d+)>/g)].map((m) => m[1]!);
  const open: string[] = [];
  return translated.replace(/\[\s*(\d+)\s*\]|\[|\]/g, (token, id?: string) => {
    if (id && empty.has(id)) return `<x${id}/>`;
    if (token === "]") return `</x${open.pop() ?? 0}>`;
    const next = pairs.shift() ?? "0";
    open.push(next);
    return `<x${next}>`;
  });
}
