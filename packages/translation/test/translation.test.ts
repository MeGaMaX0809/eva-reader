import { readFile } from "node:fs/promises";
import { openEpub } from "@entrelineas/epub-core";
import { describe, expect, it, vi } from "vitest";
import { BookTranslator, normalizeLanguage, translateSegment, type SegmentCache } from "../src/index";

const openDemo = async () => openEpub(await readFile("apps/web/public/demo/alice.epub"));
const session = (translate: (t: string) => Promise<string>) => ({ translate: vi.fn(translate), destroy: vi.fn() });

function memoryCache(): SegmentCache {
  const data = new Map<string, Awaited<ReturnType<SegmentCache["load"]>>>();
  return {
    load: async (path) => data.get(path) ?? new Map(),
    save: async (path, index, source, translation) => {
      data.set(path, (data.get(path) ?? new Map()).set(index, { source, translation }));
    },
  };
}

describe("translateSegment", () => {
  const segment = { source: "A <x1>big</x1> dog", runs: ["A", "big", "dog"], interchangeable: true };

  it("usa la frase completa si se conservan las marcas", async () => {
    const s = session(async () => "Un <x1>gran</x1> perro");
    expect(await translateSegment(s, segment)).toEqual({ text: "Un <x1>gran</x1> perro" });
  });

  it("prueba con corchetes si se pierde una marca", async () => {
    const source = "A <x1>big</x1> dog<x2/> and a <x3>red</x3> cat";
    const s = session(async (t) => (t.includes("<") ? "roto" : "Un perro [gran][2] y un gato [ rojo ]"));
    expect(await translateSegment(s, { source, runs: [], interchangeable: true })).toEqual({
      text: "Un perro <x1>gran</x1><x2/> y un gato <x3> rojo </x3>",
    });
  });

  it("no usa corchetes cuando podría confundir dos enlaces", async () => {
    const s = session(async (t) => (t.includes("<") ? "roto" : t));
    await translateSegment(s, { ...segment, interchangeable: false });
    expect(s.translate).not.toHaveBeenCalledWith("A [big] dog");
  });

  it("recurre a los fragmentos si fallan los dos métodos", async () => {
    const s = session(async (t) => (/[<[]/.test(t) ? "Un gran perro" : t.toUpperCase()));
    expect(await translateSegment(s, segment)).toEqual({ runs: ["A", "BIG", "DOG"] });
  });
});

describe("BookTranslator", () => {
  it("empieza por lo que está en pantalla y termina el libro", async () => {
    const book = await openDemo();
    const order: string[] = [];
    const s = session(async (t) => t);
    const translator = new BookTranslator(book, s, memoryCache(), {
      onTranslated: (path, index) => order.push(`${path.split("/").pop()}:${index}`),
    });
    translator.focus(book.spine[1]!, () => 3);
    const state = await translator.run();
    expect(order.slice(0, 2)).toEqual(["chapter2.xhtml:3", "chapter2.xhtml:4"]);
    expect(order).toContain("chapter2.xhtml:0");
    expect(state).toMatchObject({ status: "done", failed: 0, done: order.length, total: order.length });
    expect(s.destroy).toHaveBeenCalledOnce();
  });

  it("no vuelve a traducir lo guardado", async () => {
    const book = await openDemo();
    const cache = memoryCache();
    await new BookTranslator(book, session(async (t) => t), cache).run();
    const second = session(async (t) => t);
    const state = await new BookTranslator(book, second, cache).run();
    expect(second.translate).not.toHaveBeenCalled();
    expect(state.done).toBe(state.total);
  });

  it("tolera un fallo aislado y se detiene si el motor deja de responder", async () => {
    const book = await openDemo();
    let calls = 0;
    const flaky = session(async (t) => {
      if (++calls === 2) throw new Error("x");
      return t;
    });
    expect(await new BookTranslator(book, flaky, memoryCache()).run()).toMatchObject({ status: "done", failed: 1 });
    const broken = session(async () => {
      throw new Error("x");
    });
    expect(await new BookTranslator(book, broken, memoryCache()).run()).toMatchObject({ status: "error", failed: 5 });
  });
});

it("normalizeLanguage reduce las variantes regionales", () => {
  expect(["en-US", "ES", "zh-TW", "zh_CN", "", "xx"].map(normalizeLanguage)).toEqual(["en", "es", "zh-Hant", "zh", "", ""]);
});
