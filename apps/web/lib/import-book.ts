import { openEpub } from "@entrelineas/epub-core";
import { normalizeLanguage } from "@entrelineas/translation";
import { db } from "./db";

const MAX_BYTES = 100 * 1024 * 1024;

export async function importBook(file: Blob, fileName: string): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("El libro supera los 100 MB.");
  const book = await openEpub(await file.arrayBuffer());
  const coverBytes = book.coverPath ? await book.readBytes(book.coverPath) : null;
  const sourceLanguage = normalizeLanguage(book.metadata.language);
  const id = crypto.randomUUID();
  try {
    await db.books.add({
      id,
      title: book.metadata.title,
      author: book.metadata.author,
      fileName,
      data: file,
      cover: coverBytes && new Blob([coverBytes], { type: book.mediaType(book.coverPath!) }),
      addedAt: Date.now(),
      sourceLanguage,
      targetLanguage: sourceLanguage === "es" ? "en" : "es",
      translate: false,
      position: null,
      progress: 0,
    });
  } catch {
    throw new Error("No se pudo guardar el libro. Revisa el espacio libre del navegador.");
  }
  // Pide al navegador que no borre la biblioteca si falta espacio.
  void navigator.storage?.persist?.();
  return id;
}

const DEMO_FILE = "alice.epub";

export async function openDemoBook(): Promise<string> {
  const existing = await db.books.filter((b) => b.fileName === DEMO_FILE).first();
  if (existing) return existing.id;
  const response = await fetch(`/demo/${DEMO_FILE}`);
  if (!response.ok) throw new Error("No se pudo cargar el libro de ejemplo.");
  return importBook(await response.blob(), DEMO_FILE);
}
