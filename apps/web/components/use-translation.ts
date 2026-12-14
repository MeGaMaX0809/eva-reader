"use client";

import { exportTranslatedEpub, type EpubBook, type SegmentTranslation } from "@entrelineas/epub-core";
import {
  BookTranslator,
  chromeEngine as engine,
  languageName,
  type Availability,
  type LanguagePair,
  type TranslatorState,
} from "@entrelineas/translation";
import { useEffect, useMemo, useRef, useState } from "react";
import { db, segmentCache, type BookRecord } from "@/lib/db";

export type TranslationPhase =
  | { name: "idle" }
  | { name: "loading-language"; loaded: number }
  | { name: "running"; state: TranslatorState };

interface Options {
  record: BookRecord;
  book: EpubBook;
  onTranslated(path: string, index: number, translation: SegmentTranslation): void;
  onStart(translator: BookTranslator): void;
}

export function useTranslation({ record, book, onTranslated, onStart }: Options) {
  const [pair, setPair] = useState<LanguagePair>({ source: record.sourceLanguage, target: record.targetLanguage });
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [phase, setPhase] = useState<TranslationPhase>({ name: "idle" });
  const [error, setError] = useState("");
  const translator = useRef<BookTranslator | null>(null);
  // Cada arranque o parada invalida lo que siguiera pendiente del anterior.
  const runId = useRef(0);
  const cache = useMemo(() => segmentCache(record.id, engine.id, pair), [record.id, pair]);
  const valid = Boolean(pair.source && pair.target && pair.source !== pair.target);

  function stop() {
    runId.current++;
    translator.current?.stop();
    translator.current = null;
    setPhase({ name: "idle" });
  }

  async function start() {
    stop();
    const id = runId.current;
    const current = () => id === runId.current;
    setError("");
    setPhase({ name: "loading-language", loaded: 0 });
    try {
      const session = await engine.createSession(pair, (loaded) => {
        if (current()) setPhase({ name: "loading-language", loaded });
      });
      if (!current()) return session.destroy();
      const next = new BookTranslator(book, session, cache, {
        onTranslated: (...args) => current() && onTranslated(...args),
        onState: (state) => current() && setPhase({ name: "running", state }),
      });
      translator.current = next;
      onStart(next);
      setAvailability("ready");
      void db.books.update(record.id, { translate: true });
      await next.run();
    } catch {
      if (!current()) return;
      setPhase({ name: "idle" });
      setError("No se pudo preparar el traductor. Comprueba la conexión y vuelve a intentarlo.");
    }
  }

  useEffect(() => {
    let active = true;
    setAvailability(null);
    if (valid) {
      engine.availability(pair).then(
        (value) => {
          if (!active) return;
          setAvailability(value);
          // Si el idioma ya está descargado, se retoma sin pedir otro clic.
          if (value === "ready" && record.translate) void start();
        },
        () => active && setAvailability("unsupported"),
      );
    }
    return () => {
      active = false;
      stop();
    };
    // Solo debe repetirse al cambiar de idiomas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair]);

  function changePair(next: LanguagePair) {
    setError("");
    setPair(next);
    void db.books.update(record.id, { sourceLanguage: next.source, targetLanguage: next.target });
  }

  /** Devuelve cuántos párrafos quedaron sin traducir. */
  async function download(): Promise<number> {
    const chapters = new Map<string, ReturnType<typeof cache.load>>();
    const { data, untranslated } = await exportTranslatedEpub(book, {
      targetLanguage: pair.target,
      titleSuffix: `(${languageName(pair.target).toLowerCase()})`,
      async getTranslation(path, index, source) {
        if (!chapters.has(path)) chapters.set(path, cache.load(path));
        const hit = (await chapters.get(path)!).get(index);
        return hit?.source === source ? hit.translation : null;
      },
    });
    const url = URL.createObjectURL(new Blob([data], { type: "application/epub+zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${record.fileName.replace(/\.epub$/i, "")}.${pair.target}.epub`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return untranslated;
  }

  return { pair, changePair, valid, availability, phase, error, cache, start, stop, download, translator };
}
