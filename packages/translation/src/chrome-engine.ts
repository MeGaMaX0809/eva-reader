import type { TranslationEngine } from "./engine";

// La Translator API todavía no está en los tipos estándar del DOM.
interface Options {
  sourceLanguage: string;
  targetLanguage: string;
}
interface ChromeTranslator {
  availability(options: Options): Promise<"unavailable" | "downloadable" | "downloading" | "available">;
  create(options: Options & { monitor?: (m: EventTarget) => void }): Promise<{
    translate(text: string): Promise<string>;
    destroy(): void;
  }>;
}

const api = () => (globalThis as { Translator?: ChromeTranslator }).Translator;

/** Traductor integrado en Chrome: funciona en el dispositivo y el texto del libro no sale de él. */
export const chromeEngine: TranslationEngine = {
  id: "chrome",

  async availability({ source, target }) {
    const translator = api();
    if (!translator) return "unsupported";
    const status = await translator.availability({ sourceLanguage: source, targetLanguage: target });
    if (status === "available") return "ready";
    return status === "unavailable" ? "unsupported-pair" : "download";
  },

  async createSession({ source, target }, onProgress) {
    const translator = api();
    if (!translator) throw new Error("Este navegador no incluye el traductor.");
    return translator.create({
      sourceLanguage: source,
      targetLanguage: target,
      monitor: (m) => m.addEventListener("downloadprogress", (e) => onProgress?.((e as ProgressEvent).loaded)),
    });
  },
};
