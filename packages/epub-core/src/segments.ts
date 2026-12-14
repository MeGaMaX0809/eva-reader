import { matchesMarkers, parseMarkers, type MarkerNode } from "./markers";

const INLINE = new Set(
  ("a abbr acronym b bdi bdo big br cite code data del dfn em font i img ins kbd mark math q ruby s samp small span " +
    "strike strong sub sup svg time tt u var wbr").split(" "),
);
const OPAQUE = new Set(["br", "code", "img", "kbd", "math", "ruby", "samp", "svg", "wbr"]);
const SKIP = new Set(["audio", "canvas", "head", "iframe", "math", "object", "pre", "script", "style", "svg", "video"]);
const LETTER = /\p{L}/u;

export interface Segment {
  index: number;
  /** Texto para traducir, con marcas en lugar del formato en línea. */
  source: string;
  /** Los mismos textos por separado, por si el traductor pierde alguna marca. */
  runs: string[];
  /** Los elementos con texto son equivalentes (p. ej., solo cursivas): da igual cuál sea cuál. */
  interchangeable: boolean;
  /** Elemento que contiene el segmento. */
  parent: Element;
  nodes: ChildNode[];
  elements: Map<number, Element>;
  textNodes: Text[];
}

export type SegmentTranslation = { text: string } | { runs: string[] };

// Se compara nodeType y no instanceof porque los nodos pueden venir de un iframe.
const isElement = (n: Node): n is Element => n.nodeType === 1;
const isText = (n: Node): n is Text => n.nodeType === 3 || n.nodeType === 4;
const nameOf = (el: Element) => el.localName.toLowerCase();

function isInline(node: Node): boolean {
  if (!isElement(node)) return true;
  if (!INLINE.has(nameOf(node))) return false;
  return OPAQUE.has(nameOf(node)) || [...node.childNodes].every(isInline);
}

function isUntranslatable(el: Element): boolean {
  return SKIP.has(nameOf(el)) || el.getAttribute("translate") === "no";
}

function isOpaque(el: Element): boolean {
  return OPAQUE.has(nameOf(el)) || isUntranslatable(el) || !LETTER.test(el.textContent ?? "");
}

function describe(el: Element): string {
  return el.localName + [...el.attributes].map((a) => ` ${a.name}=${a.value}`).sort().join("");
}

function buildSegment(index: number, parent: Element, nodes: ChildNode[]): Segment | null {
  const elements = new Map<number, Element>();
  const textNodes: Text[] = [];
  const write = (list: Iterable<ChildNode>): string => {
    let out = "";
    for (const node of list) {
      if (isText(node)) {
        out += node.data.replace(/\s+/g, " ");
        if (LETTER.test(node.data)) textNodes.push(node);
      } else if (isElement(node)) {
        const id = elements.size + 1;
        elements.set(id, node);
        out += isOpaque(node) ? `<x${id}/>` : `<x${id}>${write(node.childNodes)}</x${id}>`;
      }
    }
    return out;
  };
  const source = write(nodes).replace(/ {2,}/g, " ").trim();
  if (!textNodes.length) return null;
  const runs = textNodes.map((t) => t.data.replace(/\s+/g, " ").trim());
  const kinds = new Set([...elements.values()].filter((el) => !isOpaque(el)).map(describe));
  return { index, source, runs, interchangeable: kinds.size <= 1, parent, nodes, elements, textNodes };
}

/** Divide un documento en párrafos traducibles. El orden es estable, así que el índice sirve como clave. */
export function segmentDocument(doc: Document): Segment[] {
  const segments: Segment[] = [];

  const flush = (parent: Element, run: ChildNode[]) => {
    const meaningful = run.filter((n) => (isText(n) ? n.data.trim() : isElement(n)));
    const only = meaningful[0];
    // <p><span>todo el texto</span></p>: se entra en el span para no gastar marcas.
    if (meaningful.length === 1 && only && isElement(only) && !isOpaque(only)) {
      flush(only, [...only.childNodes]);
      return;
    }
    const segment = buildSegment(segments.length, parent, run);
    if (segment) segments.push(segment);
  };

  const walk = (el: Element) => {
    if (isUntranslatable(el)) return;
    let run: ChildNode[] = [];
    for (const child of [...el.childNodes]) {
      if (isInline(child)) run.push(child);
      else {
        flush(el, run);
        run = [];
        walk(child as Element);
      }
    }
    flush(el, run);
  };

  const root = doc.documentElement;
  if (root.localName === "ncx") {
    // Índice de EPUB 2: solo son visibles los <text>.
    for (const el of root.getElementsByTagNameNS("*", "text")) flush(el, [...el.childNodes]);
  } else {
    const body = root.getElementsByTagNameNS("*", "body")[0];
    if (body) walk(body);
  }
  return segments;
}

/** Sustituye el texto del segmento y conserva los elementos originales, con sus clases, ids y enlaces. */
export function applyTranslation(segment: Segment, translation: SegmentTranslation): boolean {
  if ("runs" in translation) {
    if (translation.runs.length !== segment.textNodes.length) return false;
    segment.textNodes.forEach((node, i) => {
      const before = /^\s*/.exec(node.data)![0];
      const after = /\s*$/.exec(node.data)![0];
      node.data = before + translation.runs[i] + after;
    });
    return true;
  }

  if (!matchesMarkers(segment.source, translation.text)) return false;
  const tree = parseMarkers(translation.text)!;
  const doc = segment.parent.ownerDocument;
  const anchor = doc.createComment("");
  segment.parent.insertBefore(anchor, segment.nodes[0]!);
  for (const node of segment.nodes) node.remove();

  const build = (nodes: MarkerNode[]): Node[] =>
    nodes.map((n) => {
      if (typeof n === "string") return doc.createTextNode(n);
      const el = segment.elements.get(n.id)!;
      if (n.children) el.replaceChildren(...build(n.children));
      return el;
    });
  anchor.replaceWith(...build(tree));
  return true;
}
