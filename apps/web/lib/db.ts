import type { SegmentTranslation } from "@eva-reader/epub-core";
import type { LanguagePair, SegmentCache } from "@eva-reader/translation";
import Dexie, { type EntityTable, type Table } from "dexie";

export interface Position {
  path: string;
  /** Primer párrafo visible. No depende del tamaño de letra ni del idioma mostrado. */
  segment: number;
}

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  fileName: string;
  /** EPUB original, nunca modificado. */
  data: Blob;
  cover: Blob | null;
  addedAt: number;
  sourceLanguage: string;
  targetLanguage: string;
  /** El usuario ya pidió traducirlo: se retoma al abrirlo. */
  translate: boolean;
  position: Position | null;
  /** Avance de lectura, de 0 a 1. */
  progress: number;
}

interface SegmentRecord {
  /** Libro, motor e idiomas. */
  scope: string;
  path: string;
  index: number;
  bookId: string;
  source: string;
  translation: SegmentTranslation;
}

class LibraryDatabase extends Dexie {
  books!: EntityTable<BookRecord, "id">;
  segments!: Table<SegmentRecord, [string, string, number]>;

  constructor() {
    // Nombre anterior del proyecto: cambiarlo haría desaparecer los libros ya guardados en el navegador.
    super("entrelineas");
    this.version(1).stores({
      books: "id, addedAt",
      segments: "[scope+path+index], [scope+path], bookId",
    });
  }
}

export const db = new LibraryDatabase();

export function segmentCache(bookId: string, engineId: string, pair: LanguagePair): SegmentCache {
  const scope = [bookId, engineId, pair.source, pair.target].join("|");
  return {
    async load(path) {
      const rows = await db.segments.where("[scope+path]").equals([scope, path]).toArray();
      return new Map(rows.map((r) => [r.index, { source: r.source, translation: r.translation }]));
    },
    async save(path, index, source, translation) {
      await db.segments.put({ scope, path, index, bookId, source, translation });
    },
  };
}

export async function deleteBook(id: string): Promise<void> {
  await db.transaction("rw", db.books, db.segments, async () => {
    await db.segments.where("bookId").equals(id).delete();
    await db.books.delete(id);
  });
}
