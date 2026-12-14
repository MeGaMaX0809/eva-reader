import { describe, expect, it } from "vitest";
import { applyTranslation, matchesMarkers, parseXml, segmentDocument } from "../src/index";
import { page } from "./helpers";

const load = (body: string) => parseXml(page(body), "application/xhtml+xml");
const html = (doc: Document) => doc.body.innerHTML.replaceAll(' xmlns="http://www.w3.org/1999/xhtml"', "");

describe("segmentDocument", () => {
  it("convierte el formato en línea en marcas", () => {
    const [s] = segmentDocument(load('<p>It was <em>very</em> late<a href="#n"><sup>1</sup></a>.</p>'));
    expect(s!.source).toBe("It was <x1>very</x1> late<x2/>.");
    expect(s!.runs).toEqual(["It was", "very", "late"]);
  });

  it("separa el texto suelto mezclado con bloques", () => {
    const sources = segmentDocument(load("<div>One <b>two</b><p>Three</p>Four</div>")).map((s) => s.source);
    expect(sources).toEqual(["One <x1>two</x1>", "Three", "Four"]);
  });

  it("omite código, guiones y textos sin letras", () => {
    const doc = load('<pre>let a</pre><p>* * *</p><p>12</p><p translate="no">No</p><script>x()</script><p>Yes</p>');
    expect(segmentDocument(doc).map((s) => s.source)).toEqual(["Yes"]);
  });

  it("entra en un envoltorio único sin gastar marcas", () => {
    expect(segmentDocument(load("<p><span>Hello</span></p>"))[0]!.source).toBe("Hello");
  });
});

describe("applyTranslation", () => {
  it("permite reordenar marcas y conserva atributos", () => {
    const doc = load('<p class="a">The <em id="k">red</em> <a href="x.html">house</a></p>');
    const [s] = segmentDocument(doc);
    expect(applyTranslation(s!, { text: "La <x2>casa</x2> <x1>roja</x1>" })).toBe(true);
    expect(html(doc)).toBe('<p class="a">La <a href="x.html">casa</a> <em id="k">roja</em></p>');
  });

  it("rechaza marcas perdidas sin tocar el documento", () => {
    const doc = load("<p>A <em>big</em> dog</p>");
    const before = html(doc);
    expect(applyTranslation(segmentDocument(doc)[0]!, { text: "Un perro grande" })).toBe(false);
    expect(html(doc)).toBe(before);
  });

  it("traduce por fragmentos y respeta los espacios", () => {
    const doc = load("<p>A <em>big</em> dog</p>");
    expect(applyTranslation(segmentDocument(doc)[0]!, { runs: ["Un", "gran", "perro"] })).toBe(true);
    expect(html(doc)).toBe("<p>Un <em>gran</em> perro</p>");
  });

  it("no interpreta como HTML lo que devuelve el traductor", () => {
    const doc = load("<p>Hello</p>");
    applyTranslation(segmentDocument(doc)[0]!, { text: "<img src=x onerror=alert(1)>" });
    expect(doc.querySelector("img")).toBeNull();
  });
});

describe("matchesMarkers", () => {
  it.each([
    ["a <x1>b</x1>", "c < x1 >d</ x1 >", true],
    ["a <x1>b</x1>", "<x1>c", false],
    ["a <x1>b</x1>", "c <x1></x1> d", false],
    ["a <x1>b</x1><x2/>", "<x1>c<x2/></x1>", false],
    ["a <x1>b</x1>", "<x1>c</x1><x1>d</x1>", false],
  ])("%s -> %s: %s", (a, b, ok) => expect(matchesMarkers(a, b)).toBe(ok));
});
