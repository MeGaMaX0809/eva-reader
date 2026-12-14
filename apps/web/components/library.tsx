"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type DragEvent } from "react";
import { db, deleteBook, type BookRecord } from "@/lib/db";
import { importBook, openDemoBook } from "@/lib/import-book";

export function Library() {
  const router = useRouter();
  const books = useLiveQuery(() => db.books.orderBy("addedAt").reverse().toArray());
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  async function open(load: () => Promise<string>) {
    setError("");
    setBusy(true);
    try {
      router.push(`/read/${await load()}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !busy) void open(() => importBook(file, file.name));
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-16">
      <p className="font-serif text-xl">Entrelíneas</p>
      <h1 className="mt-8 max-w-2xl font-serif text-4xl leading-tight text-balance sm:text-5xl">
        Tus libros, en tu idioma y con su formato
      </h1>
      <p className="mt-4 max-w-xl text-muted">
        Abre un EPUB, léelo mientras se traduce y descárgalo como un libro nuevo. El original no se modifica y tus
        libros no salen de este dispositivo.
      </p>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={`mt-8 flex cursor-pointer flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-10 text-center transition-colors focus-within:border-accent hover:border-accent ${dragging ? "border-accent bg-panel" : "border-muted"}`}
      >
        <span className="btn btn-primary">{busy ? "Abriendo…" : "Elegir un EPUB"}</span>
        <span className="text-sm text-muted">o arrástralo hasta aquí · sin DRM · máximo 100 MB</span>
        <input
          type="file"
          accept=".epub,application/epub+zip"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void open(() => importBook(file, file.name));
          }}
        />
      </label>
      <p role="alert" className="mt-3 min-h-6 text-sm text-danger">
        {error}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <h2 className="font-serif text-2xl">Biblioteca</h2>
        <button className="btn" disabled={busy} onClick={() => open(openDemoBook)}>
          Probar con un libro de ejemplo
        </button>
      </div>
      {books?.length === 0 && <p className="py-8 text-muted">Todavía no hay libros.</p>}
      <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-4">
        {books?.map((book) => (
          <BookCard key={book.id} book={book} />
        ))}
      </ul>
    </main>
  );
}

function BookCard({ book }: { book: BookRecord }) {
  const [coverUrl, setCoverUrl] = useState<string>();
  useEffect(() => {
    if (!book.cover) return;
    const url = URL.createObjectURL(book.cover);
    setCoverUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [book.cover]);

  const percent = Math.round(book.progress * 100);
  return (
    <li className="flex flex-col">
      <Link href={`/read/${book.id}`} className="group block">
        <div className="aspect-[2/3] overflow-hidden rounded-sm border border-line bg-panel shadow-sm transition-shadow group-hover:shadow-md">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- es un blob local
            <img src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <p className="flex size-full items-center justify-center p-4 text-center font-serif text-lg">{book.title}</p>
          )}
        </div>
        <h3 className="mt-3 line-clamp-2 font-medium leading-snug">{book.title}</h3>
      </Link>
      <p className="text-sm text-muted">{book.author}</p>
      <div className="mt-1 flex items-center justify-between text-sm text-muted">
        <span>{percent > 0 ? `${percent} % leído` : "Sin empezar"}</span>
        <button
          className="min-h-8 px-1 underline-offset-2 hover:text-danger hover:underline"
          aria-label={`Eliminar ${book.title}`}
          onClick={() => {
            if (confirm(`¿Eliminar «${book.title}» y su traducción de este dispositivo?`)) void deleteBook(book.id);
          }}
        >
          Eliminar
        </button>
      </div>
    </li>
  );
}
