import JSZip from "jszip";
import type { EpubBook } from "./book";
import { applyTranslation, segmentDocument, type SegmentTranslation } from "./segments";
import { byLocalName, parseXml, serializeXml } from "./xml";

const XML_NS = "http://www.w3.org/XML/1998/namespace";
const RTL = new Set(["ar", "fa", "he", "ur"]);

export interface ExportOptions {
  targetLanguage: string;
  /** Se añade al título para distinguirlo del original en la biblioteca del usuario. */
  titleSuffix?: string;
  getTranslation: (path: string, index: number, source: string) => Promise<SegmentTranslation | null>;
}

export interface ExportResult {
  data: Uint8Array<ArrayBuffer>;
  /** Párrafos que quedaron en el idioma original. */
  untranslated: number;
}

/** Crea un EPUB nuevo. El original no se modifica: estilos, imágenes y tipografías se copian byte a byte. */
export async function exportTranslatedEpub(book: EpubBook, options: ExportOptions): Promise<ExportResult> {
  const { targetLanguage } = options;
  const replaced = new Map<string, string>();
  let untranslated = 0;

  for (const path of book.translatablePaths) {
    const doc = await book.loadDocument(path);
    for (const segment of segmentDocument(doc)) {
      const translation = await options.getTranslation(path, segment.index, segment.source);
      if (!translation || !applyTranslation(segment, translation)) untranslated++;
    }
    const root = doc.documentElement;
    root.setAttributeNS(XML_NS, "xml:lang", targetLanguage);
    if (root.localName === "html") {
      root.setAttribute("lang", targetLanguage);
      if (RTL.has(targetLanguage)) root.setAttribute("dir", "rtl");
      else root.removeAttribute("dir");
    }
    replaced.set(path, serializeXml(doc));
  }

  const opf = parseXml(await book.readText(book.opfPath), "application/xml");
  const language = byLocalName(opf, "language")[0];
  if (language) language.textContent = targetLanguage;
  const title = byLocalName(opf, "title")[0];
  if (title && options.titleSuffix) title.textContent = `${title.textContent?.trim()} ${options.titleSuffix}`;
  replaced.set(book.opfPath, serializeXml(opf));

  const out = new JSZip();
  // La norma exige que "mimetype" sea el primer archivo y vaya sin comprimir.
  out.file("mimetype", "application/epub+zip", { compression: "STORE" });
  for (const entry of Object.values(book.zip.files)) {
    // Una firma digital dejaría de ser válida al cambiar el texto.
    if (entry.dir || entry.name === "mimetype" || entry.name === "META-INF/signatures.xml") continue;
    const content = replaced.get(entry.name) ?? (await entry.async("uint8array"));
    out.file(entry.name, content, { createFolders: false, date: entry.date });
  }
  const data = await out.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  return { data: data as Uint8Array<ArrayBuffer>, untranslated };
}
