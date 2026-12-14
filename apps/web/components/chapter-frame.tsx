"use client";

import { applyTranslation, segmentDocument, type Segment, type SegmentTranslation } from "@entrelineas/epub-core";
import type { SegmentCache } from "@entrelineas/translation";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Preferences } from "@/lib/preferences";
import { readingCss, type ChapterRenderer } from "@/lib/render-chapter";

export interface ChapterHandle {
  apply(path: string, index: number, translation: SegmentTranslation): void;
  firstVisible(): number;
}

/** Dónde colocarse al abrir un capítulo: en un párrafo o en un ancla del libro. */
export type Target = { segment: number } | { fragment: string };

interface Props {
  ref: Ref<ChapterHandle>;
  renderer: ChapterRenderer;
  path: string;
  target: Target;
  /** Traducciones que se deben mostrar; null para ver el original. */
  cache: SegmentCache | null;
  preferences: Preferences;
  onMove(segment: number, ratio: number): void;
  onLink(href: string): void;
  onKey(key: string): void;
}

const STYLE_ID = "entrelineas-reading";

export function ChapterFrame({ ref, renderer, path, target, cache, preferences, onMove, onLink, onKey }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const segments = useRef<Segment[]>([]);
  const applied = useRef(new Set<number>());
  const [url, setUrl] = useState<string>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const css = readingCss(preferences);

  function apply(index: number, translation: SegmentTranslation) {
    const segment = segments.current[index];
    if (!segment || applied.current.has(index)) return;
    applied.current.add(index);
    applyTranslation(segment, translation);
  }

  function firstVisible(): number {
    return segments.current.find((s) => s.parent.getBoundingClientRect().bottom > 8)?.index ?? 0;
  }

  useImperativeHandle(ref, () => ({
    apply: (chapter, index, translation) => {
      if (cache && chapter === path) apply(index, translation);
    },
    firstVisible,
  }));

  useEffect(() => {
    let active = true;
    let created: string | undefined;
    renderer.render(path).then(
      (value) => {
        created = value;
        if (active) setUrl(value);
        else URL.revokeObjectURL(value);
      },
      () => active && setError(true),
    );
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [renderer, path]);

  useEffect(() => {
    const style = ready && frame.current?.contentDocument?.getElementById(STYLE_ID);
    if (style) style.textContent = css;
  }, [ready, css]);

  async function setup() {
    const doc = frame.current?.contentDocument;
    const view = frame.current?.contentWindow;
    if (!doc?.documentElement || !view) return;

    const style = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
    style.id = STYLE_ID;
    style.textContent = css;
    (doc.querySelector("head") ?? doc.documentElement).append(style);

    // Se registran antes de leer la caché: así no se pierde lo que se traduzca mientras tanto.
    segments.current = segmentDocument(doc);
    applied.current.clear();
    if (cache) {
      const saved = await cache.load(path);
      for (const [index, { source, translation }] of saved) {
        if (segments.current[index]?.source === source) apply(index, translation);
      }
    }
    if (!frame.current) return;

    if ("fragment" in target) doc.getElementById(target.fragment)?.scrollIntoView();
    else if (target.segment > 0) segments.current[target.segment]?.parent.scrollIntoView();

    const report = () => {
      const root = doc.scrollingElement ?? doc.documentElement;
      const room = root.scrollHeight - root.clientHeight;
      onMove(firstVisible(), room > 4 ? Math.min(1, root.scrollTop / room) : 1);
    };
    let timer: ReturnType<typeof setTimeout>;
    doc.addEventListener("scroll", () => {
      clearTimeout(timer);
      timer = setTimeout(() => frame.current && report(), 250);
    });
    doc.addEventListener("keydown", (e) => onKey(e.key));
    doc.addEventListener("click", (e) => {
      const link = (e.target as Element).closest?.("a");
      const href = link?.getAttribute("href") ?? link?.getAttributeNS("http://www.w3.org/1999/xlink", "href");
      if (!href) return;
      e.preventDefault();
      onLink(href);
    });
    report();
    setReady(true);
  }

  if (error) return <p className="p-10 text-center text-danger">No se pudo abrir este capítulo.</p>;
  return (
    <iframe
      ref={frame}
      src={url}
      title="Texto del libro"
      // Sin allow-scripts: el código que traiga un libro no se ejecuta.
      sandbox="allow-same-origin"
      onLoad={() => url && void setup()}
      className={`block size-full border-0 ${ready ? "" : "invisible"}`}
    />
  );
}
