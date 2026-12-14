import { segmentDocument, type EpubBook, type SegmentTranslation } from "@entrelineas/epub-core";
import type { TranslationSession } from "./engine";
import { translateSegment } from "./translate-segment";

export interface SegmentCache {
  /** Traducciones guardadas de un capítulo, por índice. `source` permite descartar las obsoletas. */
  load(path: string): Promise<Map<number, { source: string; translation: SegmentTranslation }>>;
  save(path: string, index: number, source: string, translation: SegmentTranslation): Promise<void>;
}

export interface TranslatorState {
  status: "preparing" | "translating" | "done" | "stopped" | "error";
  done: number;
  total: number;
  /** Párrafos que el motor no pudo traducir. */
  failed: number;
}

interface Item {
  index: number;
  source: string;
  runs: string[];
  interchangeable: boolean;
  translation?: SegmentTranslation;
  failed?: boolean;
}

const MAX_CONSECUTIVE_FAILURES = 5;
const REPORT_EVERY_MS = 100;

/**
 * Traduce un libro completo empezando por lo que el lector tiene en pantalla.
 * Todo se guarda en la caché, así que se puede interrumpir y continuar otro día.
 */
export class BookTranslator {
  private readonly chapters = new Map<string, Item[]>();
  private focusPath: string | null = null;
  private firstVisible: () => number = () => 0;
  private stopped = false;
  private lastReport = 0;
  private state: TranslatorState = { status: "preparing", done: 0, total: 0, failed: 0 };

  constructor(
    private readonly book: EpubBook,
    private readonly session: TranslationSession,
    private readonly cache: SegmentCache,
    private readonly events: {
      onTranslated?: (path: string, index: number, translation: SegmentTranslation) => void;
      onState?: (state: TranslatorState) => void;
    } = {},
  ) {}

  /** Da prioridad a un capítulo. `firstVisible` indica el primer párrafo en pantalla en cada momento. */
  focus(path: string, firstVisible: () => number = () => 0): void {
    this.focusPath = path;
    this.firstVisible = firstVisible;
  }

  stop(): void {
    this.stopped = true;
  }

  async run(): Promise<TranslatorState> {
    try {
      await this.prepare();
      let consecutive = 0;
      let next: { path: string; item: Item } | null;
      while (!this.stopped && (next = this.pick())) {
        const { path, item } = next;
        try {
          const translation = await translateSegment(this.session, item);
          if (this.stopped) break;
          await this.cache.save(path, item.index, item.source, translation);
          item.translation = translation;
          consecutive = 0;
          this.update({ done: this.state.done + 1 });
          this.events.onTranslated?.(path, item.index, translation);
        } catch {
          if (this.stopped) break;
          item.failed = true;
          this.update({ failed: this.state.failed + 1 });
          // Un párrafo aislado puede fallar; varios seguidos indican que el motor dejó de responder.
          if (++consecutive >= MAX_CONSECUTIVE_FAILURES) {
            this.update({ status: "error" });
            return this.state;
          }
        }
      }
      this.update({ status: this.stopped ? "stopped" : "done" });
    } catch {
      this.update({ status: this.stopped ? "stopped" : "error" });
    } finally {
      this.session.destroy();
    }
    return this.state;
  }

  private async prepare(): Promise<void> {
    let done = 0;
    let total = 0;
    for (const path of this.book.translatablePaths) {
      if (this.stopped) return;
      const cached = await this.cache.load(path);
      const items = segmentDocument(await this.book.loadDocument(path)).map(({ index, source, runs, interchangeable }): Item => {
        const hit = cached.get(index);
        return { index, source, runs, interchangeable, translation: hit?.source === source ? hit.translation : undefined };
      });
      this.chapters.set(path, items);
      total += items.length;
      done += items.filter((i) => i.translation).length;
    }
    this.update({ status: "translating", done, total });
  }

  private pick(): { path: string; item: Item } | null {
    const pending = (i: Item) => !i.translation && !i.failed;
    const focused = this.focusPath ? this.chapters.get(this.focusPath) : undefined;
    if (focused?.some(pending)) {
      const from = this.firstVisible();
      const item = focused.find((i) => i.index >= from && pending(i)) ?? focused.find(pending)!;
      return { path: this.focusPath!, item };
    }
    // Después, el libro en orden, a partir del capítulo actual.
    const paths = [...this.chapters.keys()];
    const start = Math.max(0, paths.indexOf(this.focusPath ?? ""));
    for (const path of [...paths.slice(start), ...paths.slice(0, start)]) {
      const item = this.chapters.get(path)!.find(pending);
      if (item) return { path, item };
    }
    return null;
  }

  private update(change: Partial<TranslatorState>): void {
    this.state = { ...this.state, ...change };
    const now = Date.now();
    // Los cambios de estado se avisan siempre; el avance, como mucho diez veces por segundo.
    if (!change.status && now - this.lastReport < REPORT_EVERY_MS) return;
    this.lastReport = now;
    this.events.onState?.(this.state);
  }
}
