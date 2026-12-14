"use client";

import { openEpub, resolveHref, splitHref, type EpubBook, type TocEntry } from "@entrelineas/epub-core";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { db, type BookRecord } from "@/lib/db";
import { usePreferences } from "@/lib/preferences";
import { ChapterRenderer } from "@/lib/render-chapter";
import { ChapterFrame, type ChapterHandle, type Target } from "./chapter-frame";
import { ReadingSettings, ScreenFilters } from "./reading-settings";
import { TranslationPanel } from "./translation-panel";
import { useTranslation } from "./use-translation";

interface Loaded {
  record: BookRecord;
  book: EpubBook;
  toc: TocEntry[];
}

export function Reader({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const record = await db.books.get(id);
      if (!record) throw new Error("Este libro no está en este dispositivo.");
      const book = await openEpub(await record.data.arrayBuffer());
      const toc = await book.loadToc().catch(() => []);
      if (active) setLoaded({ record, book, toc });
    })().catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return (
      <main className="mx-auto max-w-md px-5 py-24 text-center">
        <p role="alert">{error}</p>
        <Link href="/" className="btn mt-6">
          Volver a la biblioteca
        </Link>
      </main>
    );
  }
  if (!loaded) return <p className="py-24 text-center text-muted">Abriendo el libro…</p>;
  return <OpenBook {...loaded} />;
}

type Panel = "toc" | "translation" | "settings";

function OpenBook({ record, book, toc }: Loaded) {
  const preferences = usePreferences();
  const frame = useRef<ChapterHandle>(null);
  const [renderer, setRenderer] = useState<ChapterRenderer | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [ratio, setRatio] = useState(0);
  const [place, setPlace] = useState<{ path: string; target: Target; visit: number }>(() => {
    const saved = record.position;
    return saved && book.spine.includes(saved.path)
      ? { path: saved.path, target: { segment: saved.segment }, visit: 0 }
      : { path: book.spine[0]!, target: { segment: 0 }, visit: 0 };
  });
  const placeRef = useRef(place);
  placeRef.current = place;

  const translation = useTranslation({
    record,
    book,
    onTranslated: (path, index, value) => frame.current?.apply(path, index, value),
    onStart: (translator) => translator.focus(placeRef.current.path, () => frame.current?.firstVisible() ?? 0),
  });

  useEffect(() => {
    const value = new ChapterRenderer(book);
    setRenderer(value);
    return () => value.dispose();
  }, [book]);

  const chapter = book.spine.indexOf(place.path);
  const progress = (chapter + ratio) / book.spine.length;

  function go(path: string, target: Target) {
    if (!book.spine.includes(path)) return;
    setPlace((p) => ({ path, target, visit: p.visit + 1 }));
    translation.translator.current?.focus(path, () => frame.current?.firstVisible() ?? 0);
  }

  function step(delta: number) {
    const path = book.spine[chapter + delta];
    if (path) go(path, { segment: 0 });
  }

  function onKey(key: string) {
    if (key === "ArrowRight") step(1);
    else if (key === "ArrowLeft") step(-1);
    else if (key === "Escape") setPanel(null);
  }
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      // En los controles deslizantes y listas, las flechas ya tienen su función.
      if (e.key === "Escape" || !(e.target as Element).closest?.("input, select")) onKeyRef.current(e.key);
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  function onLink(href: string) {
    const path = resolveHref(place.path, href);
    if (path) {
      const { fragment } = splitHref(href);
      go(path, fragment ? { fragment: decodeURIComponent(fragment) } : { segment: 0 });
    } else if (/^https?:/i.test(href) && confirm(`Este enlace abre otra página:\n${href}`)) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  }

  function onMove(segment: number, value: number) {
    setRatio(value);
    void db.books.update(record.id, {
      position: { path: place.path, segment },
      progress: (chapter + value) / book.spine.length,
    });
  }

  const toggle = (name: Panel) => setPanel((p) => (p === name ? null : name));
  const { phase } = translation;
  const running = phase.name === "running" && phase.state.total > 0 ? phase.state : null;
  const translationLabel =
    running && running.status !== "done" ? `Traducir · ${Math.floor((running.done / running.total) * 100)} %` : "Traducir";

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <Link href="/" className="btn">
          Biblioteca
        </Link>
        <PanelButton active={panel === "toc"} onClick={() => toggle("toc")}>
          Índice
        </PanelButton>
        <h1 className="order-last w-full truncate text-center font-serif sm:order-none sm:w-auto sm:flex-1">
          {record.title}
        </h1>
        <button
          className="btn aria-pressed:border-accent"
          aria-pressed={showOriginal}
          onClick={() => {
            const segment = frame.current?.firstVisible() ?? 0;
            setShowOriginal((v) => !v);
            go(place.path, { segment });
          }}
        >
          Ver original
        </button>
        <PanelButton active={panel === "translation"} onClick={() => toggle("translation")}>
          {translationLabel}
        </PanelButton>
        <PanelButton active={panel === "settings"} onClick={() => toggle("settings")}>
          Lectura
        </PanelButton>
      </header>

      <div className="relative min-h-0 flex-1">
        {renderer && (
          <ChapterFrame
            key={`${place.path}|${place.visit}|${translation.pair.source}|${translation.pair.target}`}
            ref={frame}
            renderer={renderer}
            path={place.path}
            target={place.target}
            cache={showOriginal ? null : translation.cache}
            preferences={preferences}
            onMove={onMove}
            onLink={onLink}
            onKey={onKey}
          />
        )}
        {panel && (
          <aside
            aria-label={{ toc: "Índice", translation: "Traducción", settings: "Ajustes de lectura" }[panel]}
            className={`absolute top-3 z-10 max-h-[calc(100%-1.5rem)] w-[min(22rem,calc(100%-1.5rem))] overflow-y-auto rounded-lg border border-line bg-panel p-4 shadow-lg ${panel === "toc" ? "left-3" : "right-3"}`}
          >
            {panel === "toc" && (
              <Toc
                entries={toc.length ? toc : book.spine.map((path, i) => ({ path, label: `Sección ${i + 1}`, fragment: "", depth: 0 }))}
                current={place.path}
                onSelect={(entry) => {
                  setPanel(null);
                  go(entry.path, entry.fragment ? { fragment: entry.fragment } : { segment: 0 });
                }}
              />
            )}
            {panel === "translation" && <TranslationPanel translation={translation} />}
            {panel === "settings" && <ReadingSettings preferences={preferences} />}
          </aside>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-sm">
        <button className="btn" disabled={chapter <= 0} onClick={() => step(-1)}>
          Anterior
        </button>
        <span className="tabular-nums text-muted">
          {chapter + 1} de {book.spine.length} · {Math.round(progress * 100)} %
        </span>
        <button className="btn" disabled={chapter >= book.spine.length - 1} onClick={() => step(1)}>
          Siguiente
        </button>
      </footer>
      <ScreenFilters {...preferences} />
    </div>
  );
}

function PanelButton({ active, onClick, children }: { active: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button className="btn tabular-nums aria-expanded:border-accent" aria-expanded={active} onClick={onClick}>
      {children}
    </button>
  );
}

interface TocProps {
  entries: TocEntry[];
  current: string;
  onSelect(entry: TocEntry): void;
}

function Toc({ entries, current, onSelect }: TocProps) {
  return (
    <ul className="text-sm">
      {entries.map((entry, i) => (
        <li key={i} style={{ paddingLeft: `${entry.depth}rem` }}>
          <button
            className={`min-h-10 w-full rounded px-2 py-1.5 text-left hover:bg-paper ${entry.path === current ? "font-medium text-accent" : ""}`}
            onClick={() => onSelect(entry)}
          >
            {entry.label}
          </button>
        </li>
      ))}
    </ul>
  );
}
