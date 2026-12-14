const XML_ENTITIES = new Set(["amp", "lt", "gt", "quot", "apos"]);

/** Decodifica los bytes respetando el BOM o la codificación declarada en el XML. */
export function decodeBytes(bytes: Uint8Array): string {
  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";
  else {
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
    encoding = /<\?xml[^>]*encoding=["']([^"']+)["']/i.exec(head)?.[1] ?? encoding;
  }
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** XML solo conoce cinco entidades; los libros suelen usar también las de HTML (&nbsp;, &eacute;...). */
function replaceHtmlEntities(source: string): string {
  const cache = new Map<string, string>();
  return source.replace(/&([a-z][a-z0-9]*);/gi, (match, name: string) => {
    if (XML_ENTITIES.has(name)) return match;
    let value = cache.get(name);
    if (value === undefined) {
      // El <i> evita que el analizador descarte un espacio inicial.
      const html = new DOMParser().parseFromString(`<i>${match}</i>`, "text/html");
      const text = html.querySelector("i")?.textContent ?? match;
      value = text === match ? `&amp;${name};` : [...text].map((c) => `&#${c.codePointAt(0)};`).join("");
      cache.set(name, value);
    }
    return value;
  });
}

export function parseXml(source: string, type: "application/xml" | "application/xhtml+xml"): Document {
  const clean = replaceHtmlEntities(source.replace(/^﻿?\s*(<\?xml[^>]*\?>)?\s*/, ""));
  const doc = new DOMParser().parseFromString(clean, type);
  if (doc.getElementsByTagName("parsererror").length === 0) return doc;
  if (type === "application/xhtml+xml") {
    // Capítulo mal formado: el analizador HTML es tolerante.
    return new DOMParser().parseFromString(clean, "text/html");
  }
  throw new Error("XML no válido");
}

export function serializeXml(doc: Document): string {
  const body = new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, "");
  return `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
}

/** Busca por nombre local, sin depender del prefijo que use cada libro (dc:title, opf:item...). */
export function byLocalName(root: Document | Element, name: string): Element[] {
  return [...root.getElementsByTagNameNS("*", name)];
}
