import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";

/** Traductor simulado: pone en mayúsculas lo que está fuera de las marcas. */
async function fakeTranslator(page: Page) {
  await page.addInitScript(() => {
    const translate = async (text: string) => {
      await new Promise((r) => setTimeout(r, 5));
      return text.replace(/(<[^>]*>)|([^<]+)/g, (_m, tag, words) => tag ?? words.toUpperCase());
    };
    Object.assign(window, {
      Translator: {
        availability: async () => "available",
        create: async () => ({ translate, destroy() {} }),
      },
    });
  });
}

async function openDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Probar con un libro de ejemplo" }).click();
  const book = page.frameLocator("iframe");
  await expect(book.locator("h1")).toContainText("Down the Rabbit-Hole");
  await expect(page.locator("iframe")).toBeVisible();
  return book;
}

test("traduce en pantalla, muestra el original y descarga un EPUB que se puede volver a abrir", async ({ page }) => {
  await fakeTranslator(page);
  const book = await openDemo(page);
  await page.getByRole("button", { name: "Traducir", exact: true }).click();
  const download = page.getByRole("button", { name: "Descargar EPUB" });
  await expect(download).toBeDisabled();
  await page.getByRole("button", { name: "Traducir libro" }).click();

  await expect(book.locator("h1")).toContainText("DOWN THE RABBIT-HOLE");
  await expect(book.locator("em").first()).toHaveText("VERY");
  await expect(book.locator("a#ref1")).toHaveAttribute("href", "#note1");

  await page.getByRole("button", { name: "Ver original" }).click();
  await expect(book.locator("h1")).toContainText("Down the Rabbit-Hole");
  await page.getByRole("button", { name: "Ver original" }).click();
  await expect(book.locator("h1")).toContainText("DOWN THE RABBIT-HOLE");

  await expect(page.getByText("Traducción terminada")).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(file.suggestedFilename()).toBe("alice.es.epub");
  const path = "test-results/epub/alice.es.epub";
  await file.saveAs(path);

  await page.getByRole("link", { name: "Biblioteca" }).click();
  await page.locator("input[type=file]").setInputFiles(path);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("(español)");
  await expect(book.locator("h1")).toContainText("DOWN THE RABBIT-HOLE");
});

test("los modos y la protección ocular se aplican y se recuerdan", async ({ page }) => {
  const book = await openDemo(page);
  const color = () => book.locator("p").nth(1).evaluate((el) => getComputedStyle(el).color);
  const before = await color();
  await page.getByRole("button", { name: "Lectura" }).click();
  await page.getByText("Oscuro").click();
  await expect.poll(color).toBe("rgb(220, 218, 211)");
  expect(before).not.toBe("rgb(220, 218, 211)");

  await page.getByLabel("Protección ocular").check();
  const filter = page.getByTestId("warm-filter");
  await page.getByLabel("Intensidad").fill("20");
  await expect(filter).toHaveCSS("opacity", "0.14");
  await page.getByLabel("Intensidad").fill("100");
  await expect(filter).toHaveCSS("opacity", "0.7");

  await page.reload();
  await expect(filter).toHaveCSS("opacity", "0.7");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("sigue enlaces internos y retoma la lectura donde se dejó", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 420 });
  const book = await openDemo(page);
  await page.getByRole("button", { name: "Índice" }).click();
  await page.getByRole("button", { name: "The Pool of Tears" }).click();
  await expect(book.locator("h1")).toContainText("The Pool of Tears");

  await book.getByRole("link", { name: "the rabbit’s watch" }).click();
  await expect(book.locator("h1")).toContainText("Down the Rabbit-Hole");
  await expect(book.locator("#ref1")).toBeInViewport();

  const last = book.locator("#note1");
  await last.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator("iframe")).toBeVisible();
  await expect(last).toBeInViewport();
});

test("sin traductor se puede leer y se explica qué hacer", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, "Translator"));
  await openDemo(page);
  await page.getByRole("button", { name: "Traducir", exact: true }).click();
  await expect(page.getByText("Este navegador no incluye traductor")).toBeVisible();
  await expect(page.getByRole("button", { name: "Traducir libro" })).toBeDisabled();
});

test("un libro no puede ejecutar código ni conectarse a internet", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => r.url().includes("example.com") && external.push(r.url()));
  const zip = new JSZip();
  zip.file("META-INF/container.xml", '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="a.opf"/></rootfiles></container>');
  zip.file("a.opf", '<package xmlns="http://www.idpf.org/2007/opf"><metadata/><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file("a.xhtml", `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title>
    <style>@import "https://example.com/a.css"; p { background: url(https://example.com/b.png) }</style>
    <script>parent.hacked = 1</script></head>
    <body onload="parent.hacked = 2"><p>Hola</p><img src="x" onerror="parent.hacked = 3"/>
    <img src="https://example.com/c.png"/><div style="background:url(https://example.com/d.png)">a</div></body></html>`);
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "malo.epub",
    mimeType: "application/epub+zip",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  });
  await expect(page.frameLocator("iframe").getByText("Hola")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
  expect(external).toEqual([]);
});

test("avisa si el archivo no es un EPUB", async ({ page }) => {
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({ name: "x.epub", mimeType: "", buffer: Buffer.from("hola") });
  await expect(page.getByText("El archivo no es un EPUB válido.")).toBeVisible();
});
