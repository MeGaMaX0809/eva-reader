import JSZip from "jszip";

interface Fixture {
  chapters: Record<string, string>;
  extra?: Record<string, string>;
  manifestExtra?: string;
}

export const page = (body: string) =>
  `<?xml version="1.0"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><head><title>T</title></head><body>${body}</body></html>`;

export async function makeEpub({ chapters, extra = {}, manifestExtra = "" }: Fixture): Promise<Uint8Array> {
  const zip = new JSZip();
  const names = Object.keys(chapters);
  const items = names.map(
    (n, i) => `<item id="c${i}" href="${encodeURIComponent(n)}" media-type="application/xhtml+xml"/>`,
  );
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/a.opf"/></rootfiles></container>`,
  );
  zip.file(
    "OPS/a.opf",
    `<package xmlns="http://www.idpf.org/2007/opf" version="2.0">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Libro</dc:title><dc:language>en-US</dc:language></metadata>
    <manifest>${items.join("")}${manifestExtra}</manifest>
    <spine>${names.map((_, i) => `<itemref idref="c${i}"/>`).join("")}</spine></package>`,
  );
  for (const [name, content] of Object.entries(chapters)) zip.file(`OPS/${name}`, content);
  for (const [name, content] of Object.entries(extra)) zip.file(name, content);
  return zip.generateAsync({ type: "uint8array" });
}
