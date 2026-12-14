import JSZip from "jszip";
import { resolveHref, splitHref } from "./paths";
import { byLocalName, decodeBytes, parseXml } from "./xml";

export type EpubErrorCode = "not-epub" | "drm" | "damaged";

export class EpubError extends Error {
  readonly code: EpubErrorCode;
  constructor(code: EpubErrorCode, message: string) {
    super(message);
    this.name = "EpubError";
    this.code = code;
  }
}

export interface BookMetadata {
  title: string;
  author: string;
  /** Código de idioma declarado por el libro; puede faltar o ser incorrecto. */
  language: string;
}

export interface TocEntry {
  label: string;
  path: string;
  fragment: string;
  depth: number;
}

interface ManifestItem {
  id: string;
  path: string;
  mediaType: string;
  properties: string[];
}

// Ofuscar tipografías no es DRM: el texto del libro sigue siendo legible.
const FONT_OBFUSCATION = new Set(["http://www.idpf.org/2008/embedding", "http://ns.adobe.com/pdf/enc#RC"]);

export class EpubBook {
  constructor(
    readonly zip: JSZip,
    readonly opfPath: string,
    readonly metadata: BookMetadata,
    private readonly manifest: ManifestItem[],
    /** Rutas de los capítulos en orden de lectura. */
    readonly spine: string[],
    readonly coverPath: string | null,
  ) {}

  mediaType(path: string): string {
    return this.manifest.find((i) => i.path === path)?.mediaType ?? "application/octet-stream";
  }

  private existing(match: (item: ManifestItem) => boolean): string | null {
    const path = this.manifest.find(match)?.path;
    return path && this.zip.file(path) ? path : null;
  }

  get navPath(): string | null {
    return this.existing((i) => i.properties.includes("nav"));
  }

  get ncxPath(): string | null {
    return this.existing((i) => i.mediaType === "application/x-dtbncx+xml");
  }

  /** Capítulos e índices: todo lo que contiene texto visible para el lector. */
  get translatablePaths(): string[] {
    const extra = [this.navPath, this.ncxPath].filter((p): p is string => p !== null);
    return [...new Set([...this.spine, ...extra])];
  }

  async readBytes(path: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const bytes = await this.zip.file(path)?.async("uint8array");
    return (bytes as Uint8Array<ArrayBuffer> | undefined) ?? null;
  }

  async readText(path: string): Promise<string> {
    const bytes = await this.readBytes(path);
    if (!bytes) throw new EpubError("damaged", `Falta un archivo del libro: ${path}`);
    return decodeBytes(bytes);
  }

  /** Cada llamada devuelve un documento nuevo; modificarlo no altera el libro. */
  async loadDocument(path: string): Promise<Document> {
    const type = path === this.ncxPath ? "application/xml" : "application/xhtml+xml";
    return parseXml(await this.readText(path), type);
  }

  async loadToc(): Promise<TocEntry[]> {
    const entries: TocEntry[] = [];
    const add = (base: string, label: string | null | undefined, href: string | null | undefined, depth: number) => {
      const path = href ? resolveHref(base, href) : null;
      const text = label?.replace(/\s+/g, " ").trim();
      if (path && text) entries.push({ label: text, path, fragment: splitHref(href!).fragment, depth });
    };
    const childrenOf = (el: Element, name: string) => [...el.children].filter((c) => c.localName === name);

    const nav = this.navPath;
    if (nav) {
      const navs = byLocalName(await this.loadDocument(nav), "nav");
      const isToc = (n: Element) => [...n.attributes].some((a) => a.localName.endsWith("type") && a.value === "toc");
      const visit = (list: Element, depth: number) => {
        for (const li of childrenOf(list, "li")) {
          const link = childrenOf(li, "a")[0];
          if (link) add(nav, link.textContent, link.getAttribute("href"), depth);
          for (const sub of childrenOf(li, "ol")) visit(sub, depth + 1);
        }
      };
      const toc = navs.find(isToc) ?? navs[0];
      const root = toc && byLocalName(toc, "ol")[0];
      if (root) visit(root, 0);
    }

    const ncx = this.ncxPath;
    if (!entries.length && ncx) {
      const visit = (parent: Element, depth: number) => {
        for (const point of childrenOf(parent, "navPoint")) {
          const label = childrenOf(point, "navLabel")[0]?.textContent;
          add(ncx, label, childrenOf(point, "content")[0]?.getAttribute("src"), depth);
          visit(point, depth + 1);
        }
      };
      const map = byLocalName(await this.loadDocument(ncx), "navMap")[0];
      if (map) visit(map, 0);
    }
    return entries;
  }
}

async function readXml(zip: JSZip, path: string): Promise<Document> {
  const file = zip.file(path);
  if (!file) throw new Error(`falta ${path}`);
  return parseXml(decodeBytes(await file.async("uint8array")), "application/xml");
}

async function assertNoDrm(zip: JSZip): Promise<void> {
  const drm = () => new EpubError("drm", "Este libro está protegido con DRM y no se puede abrir.");
  if (zip.file("META-INF/rights.xml") || zip.file("META-INF/license.lcpl")) throw drm();
  if (!zip.file("META-INF/encryption.xml")) return;
  const doc = await readXml(zip, "META-INF/encryption.xml");
  const methods = byLocalName(doc, "EncryptedData").map(
    (data) => byLocalName(data, "EncryptionMethod")[0]?.getAttribute("Algorithm") ?? "",
  );
  if (methods.some((m) => !FONT_OBFUSCATION.has(m))) throw drm();
}

export async function openEpub(data: ArrayBuffer | Uint8Array): Promise<EpubBook> {
  const notEpub = () => new EpubError("not-epub", "El archivo no es un EPUB válido.");
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw notEpub();
  }
  if (!zip.file("META-INF/container.xml")) throw notEpub();

  try {
    await assertNoDrm(zip);
    const container = await readXml(zip, "META-INF/container.xml");
    const opfPath = byLocalName(container, "rootfile")[0]?.getAttribute("full-path");
    if (!opfPath) throw new Error("falta el archivo OPF");
    const opf = await readXml(zip, opfPath);

    const manifest: ManifestItem[] = [];
    for (const el of byLocalName(opf, "item")) {
      const path = resolveHref(opfPath, el.getAttribute("href") ?? "");
      if (path === null) continue;
      manifest.push({
        id: el.getAttribute("id") ?? "",
        path,
        mediaType: el.getAttribute("media-type") ?? "",
        properties: (el.getAttribute("properties") ?? "").split(/\s+/),
      });
    }
    const byId = new Map(manifest.map((i) => [i.id, i]));
    const spine = byLocalName(opf, "itemref").flatMap((el) => {
      const item = byId.get(el.getAttribute("idref") ?? "");
      return item && /html/.test(item.mediaType) && zip.file(item.path) ? [item.path] : [];
    });
    if (!spine.length) throw new Error("no tiene capítulos");

    const text = (name: string) => byLocalName(opf, name)[0]?.textContent?.trim() ?? "";
    const coverId = byLocalName(opf, "meta").find((m) => m.getAttribute("name") === "cover")?.getAttribute("content");
    const cover = manifest.find((i) => i.properties.includes("cover-image")) ?? byId.get(coverId ?? "");

    return new EpubBook(
      zip,
      opfPath,
      { title: text("title") || "Sin título", author: text("creator"), language: text("language") },
      manifest,
      [...new Set(spine)],
      cover?.mediaType.startsWith("image/") ? cover.path : null,
    );
  } catch (error) {
    if (error instanceof EpubError) throw error;
    throw new EpubError("damaged", `El libro está dañado: ${(error as Error).message}.`);
  }
}
