import { resolveHref, serializeXml, type EpubBook } from "@entrelineas/epub-core";
import type { Preferences } from "./preferences";

const XHTML = "http://www.w3.org/1999/xhtml";
const XLINK = "http://www.w3.org/1999/xlink";

// Un EPUB es contenido ajeno: ni scripts ni conexiones externas (también evita el rastreo con imágenes).
const CSP = "default-src 'none'; img-src blob: data:; media-src blob: data:; font-src blob: data:; style-src 'unsafe-inline'";
const FORBIDDEN = "script, base, iframe, object, embed, form, meta[http-equiv], link:not([rel~='stylesheet'])";

/** Convierte capítulos en URL listas para mostrar en un iframe aislado. */
export class ChapterRenderer {
  private readonly urls = new Map<string, Promise<string | null>>();

  constructor(private readonly book: EpubBook) {}

  async render(path: string): Promise<string> {
    const doc = await this.book.loadDocument(path);
    doc.querySelectorAll(FORBIDDEN).forEach((el) => el.remove());

    const jobs: Promise<void>[] = [];
    for (const el of doc.querySelectorAll("*")) {
      for (const attr of [...el.attributes]) {
        if (/^on/i.test(attr.localName)) el.removeAttributeNode(attr);
      }
      el.removeAttribute("srcset");
      for (const name of ["src", "poster"]) {
        const value = el.getAttribute(name);
        if (value) jobs.push(this.resourceUrl(path, value).then((url) => el.setAttribute(name, url)));
      }
      if (el.localName === "image") {
        const value = el.getAttribute("href") ?? el.getAttributeNS(XLINK, "href");
        if (value) jobs.push(this.resourceUrl(path, value).then((url) => el.setAttribute("href", url)));
      }
      const css = el.getAttribute("style");
      if (css?.includes("url(")) jobs.push(this.resolveCss(path, css).then((v) => el.setAttribute("style", v)));
      if (el.localName === "style") {
        jobs.push(this.resolveCss(path, el.textContent ?? "").then((v) => void (el.textContent = v)));
      }
      if (el.localName === "link") jobs.push(this.inlineStylesheet(path, el));
    }
    await Promise.all(jobs);

    let head = doc.querySelector("head");
    if (!head) {
      head = doc.createElementNS(XHTML, "head");
      doc.documentElement.prepend(head);
    }
    const meta = doc.createElementNS(XHTML, "meta");
    meta.setAttribute("http-equiv", "Content-Security-Policy");
    meta.setAttribute("content", CSP);
    head.prepend(meta);
    return URL.createObjectURL(new Blob([serializeXml(doc)], { type: "application/xhtml+xml" }));
  }

  dispose(): void {
    for (const url of this.urls.values()) void url.then((u) => u && URL.revokeObjectURL(u));
    this.urls.clear();
  }

  private async resourceUrl(from: string, href: string): Promise<string> {
    if (href.startsWith("data:")) return href;
    const path = resolveHref(from, href);
    if (!path) return "data:,";
    let url = this.urls.get(path);
    if (!url) {
      url = this.book
        .readBytes(path)
        .then((bytes) => bytes && URL.createObjectURL(new Blob([bytes], { type: this.book.mediaType(path) })));
      this.urls.set(path, url);
    }
    return (await url) ?? "data:,";
  }

  private async inlineStylesheet(from: string, link: Element): Promise<void> {
    const path = resolveHref(from, link.getAttribute("href") ?? "");
    const style = link.ownerDocument.createElementNS(XHTML, "style");
    const media = link.getAttribute("media");
    if (media) style.setAttribute("media", media);
    style.textContent = path ? await this.readCss(path) : "";
    link.replaceWith(style);
  }

  private async readCss(path: string, depth = 0): Promise<string> {
    if (depth > 5 || !this.book.zip.file(path)) return "";
    return this.resolveCss(path, await this.book.readText(path), depth);
  }

  private async resolveCss(from: string, css: string, depth = 0): Promise<string> {
    const withImports = await replaceAsync(
      css,
      /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g,
      async (_match, href, media) => {
        const path = resolveHref(from, href!);
        const content = path ? await this.readCss(path, depth + 1) : "";
        return media?.trim() ? `@media ${media} {${content}}` : content;
      },
    );
    return replaceAsync(withImports, /url\(\s*["']?([^"')]+)["']?\s*\)/g, async (match, href) =>
      /^(blob|data):/.test(href!) ? match : `url("${await this.resourceUrl(from, href!)}")`,
    );
  }
}

async function replaceAsync(
  text: string,
  pattern: RegExp,
  replace: (...groups: (string | undefined)[]) => Promise<string | undefined>,
): Promise<string> {
  const matches = [...text.matchAll(pattern)];
  const values = await Promise.all(matches.map((m) => replace(...m)));
  let out = "";
  let last = 0;
  matches.forEach((m, i) => {
    out += text.slice(last, m.index) + (values[i] ?? "");
    last = m.index + m[0].length;
  });
  return out + text.slice(last);
}

const PALETTE = {
  light: null,
  dark: { background: "#15181a", ink: "#dcdad3", link: "#86c5bd" },
  sepia: { background: "#f3e9d4", ink: "#40352a", link: "#7a4520" },
};

/** Ajustes de lectura. Solo afectan a la pantalla, nunca al archivo descargado. */
export function readingCss({ theme, fontSize }: Preferences): string {
  const colors = PALETTE[theme];
  return `
    html { background: ${colors?.background ?? "#fff"} !important; overflow-x: hidden;
      color-scheme: ${theme === "dark" ? "dark" : "light"}; }
    body { zoom: ${fontSize / 100}; box-sizing: border-box; max-width: 42rem !important;
      margin: 0 auto !important; padding: 2.5rem 1.25rem 6rem !important; overflow-wrap: break-word; }
    img, svg, video { max-width: 100% !important; object-fit: contain; }
    ${colors ? `
    body, body *:not(svg *) { color: ${colors.ink} !important; background-color: transparent !important;
      border-color: currentColor !important; }
    body a[href], body a[href] * { color: ${colors.link} !important; }` : ""}`;
}
