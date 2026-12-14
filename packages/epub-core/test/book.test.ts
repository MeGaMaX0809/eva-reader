import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { exportTranslatedEpub, openEpub, resolveHref, segmentDocument } from "../src/index";
import { makeEpub, page } from "./helpers";

const demo = async () => new Uint8Array(await readFile("apps/web/public/demo/alice.epub"));
/** Traductor de prueba: mayúsculas fuera de las marcas. */
const upper = (s: string) => s.replace(/(<[^>]*>)|([^<]+)/g, (_, tag, text) => tag ?? text.toUpperCase());

describe("openEpub", () => {
  it("lee metadatos, capítulos, portada e índice", async () => {
    const book = await openEpub(await demo());
    expect(book.metadata).toEqual({
      title: "Alice’s Adventures in Wonderland",
      author: "Lewis Carroll",
      language: "en",
    });
    expect(book.spine).toEqual(["EPUB/text/chapter1.xhtml", "EPUB/text/chapter2.xhtml"]);
    expect(book.coverPath).toBe("EPUB/images/cover.svg");
    expect((await book.loadToc()).map((t) => t.label)).toEqual(["Down the Rabbit-Hole", "The Pool of Tears"]);
  });

  it("lee el índice NCX de EPUB 2 y nombres con espacios", async () => {
    const book = await openEpub(
      await makeEpub({
        chapters: { "cap 1.xhtml": page("<p>Hi</p>") },
        manifestExtra: '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
        extra: {
          "OPS/toc.ncx":
            '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint><navLabel><text>One</text></navLabel><content src="cap%201.xhtml#a"/></navPoint></navMap></ncx>',
        },
      }),
    );
    expect(await book.loadToc()).toEqual([{ label: "One", path: "OPS/cap 1.xhtml", fragment: "a", depth: 0 }]);
    expect(segmentDocument(await book.loadDocument("OPS/toc.ncx"))[0]!.source).toBe("One");
  });

  it("tolera entidades HTML y capítulos mal formados", async () => {
    const book = await openEpub(
      await makeEpub({
        chapters: {
          "a.xhtml": page("<p>Caf&eacute; &amp; t&egrave;</p>"),
          "b.xhtml": page("<p>Roto<br>aquí</p>"),
        },
      }),
    );
    const text = async (p: string) => segmentDocument(await book.loadDocument(p))[0]!.source;
    expect(await text("OPS/a.xhtml")).toBe("Café & tè");
    expect(await text("OPS/b.xhtml")).toBe("Roto<x1/>aquí");
  });

  it("rechaza archivos ajenos y libros con DRM, pero acepta tipografías ofuscadas", async () => {
    await expect(openEpub(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ code: "not-epub" });
    const encrypted = (algorithm: string) =>
      makeEpub({
        chapters: { "a.xhtml": page("<p>Hi</p>") },
        extra: {
          "META-INF/encryption.xml": `<encryption xmlns:e="u"><e:EncryptedData><e:EncryptionMethod Algorithm="${algorithm}"/></e:EncryptedData></encryption>`,
        },
      });
    await expect(openEpub(await encrypted("http://www.w3.org/2001/04/xmlenc#aes128-cbc"))).rejects.toMatchObject({
      code: "drm",
    });
    await expect(openEpub(await encrypted("http://www.idpf.org/2008/embedding"))).resolves.toBeTruthy();
  });
});

describe("exportTranslatedEpub", () => {
  it("traduce el texto y copia el resto sin cambios", async () => {
    const original = await demo();
    const copy = original.slice();
    const book = await openEpub(original);
    const { data, untranslated } = await exportTranslatedEpub(book, {
      targetLanguage: "es",
      titleSuffix: "(español)",
      getTranslation: async (_path, _index, source) => ({ text: upper(source) }),
    });
    expect(untranslated).toBe(0);
    expect(original).toEqual(copy);

    // "mimetype" debe ser el primer archivo y estar sin comprimir.
    expect(new TextDecoder().decode(data.slice(30, 58))).toBe("mimetypeapplication/epub+zip");
    const before = await JSZip.loadAsync(original);
    const after = await JSZip.loadAsync(data);
    expect(Object.keys(after.files)).toEqual(Object.keys(before.files));
    for (const name of ["EPUB/styles/book.css", "EPUB/images/cover.svg"]) {
      expect(await after.file(name)!.async("string")).toBe(await before.file(name)!.async("string"));
    }

    const out = await openEpub(data);
    expect(out.metadata).toMatchObject({ title: "Alice’s Adventures in Wonderland (español)", language: "es" });
    expect((await out.loadToc())[0]!.label).toBe("DOWN THE RABBIT-HOLE");

    // Misma estructura: idénticos elementos y atributos dentro del cuerpo.
    const shape = (d: Document) =>
      [...d.body.querySelectorAll("*")].map((e) => e.localName + [...e.attributes].map((x) => `${x.name}=${x.value}`));
    for (const path of book.spine) {
      const translated = await out.loadDocument(path);
      expect(shape(translated)).toEqual(shape(await book.loadDocument(path)));
      expect(translated.documentElement.getAttribute("lang")).toBe("es");
    }
  });

  it("cuenta los párrafos sin traducir y los deja en el idioma original", async () => {
    const book = await openEpub(await makeEpub({ chapters: { "a.xhtml": page("<p>Hi</p><p>Bye</p>") } }));
    const { data, untranslated } = await exportTranslatedEpub(book, {
      targetLanguage: "es",
      getTranslation: async (_path, index) => (index === 0 ? { text: "Hola" } : null),
    });
    expect(untranslated).toBe(1);
    const doc = await (await openEpub(data)).loadDocument("OPS/a.xhtml");
    expect(doc.body.textContent).toBe("HolaBye");
  });
});

it("resolveHref normaliza rutas y descarta enlaces externos", () => {
  expect(resolveHref("a/b/c.xhtml", "../img/x%20y.png#z")).toBe("a/img/x y.png");
  expect(resolveHref("a/c.xhtml", "#n")).toBe("a/c.xhtml");
  expect(resolveHref("a/c.xhtml", "https://x.com/a")).toBeNull();
});
