export interface LanguagePair {
  source: string;
  target: string;
}

/**
 * - ready: se puede traducir ya.
 * - download: antes hay que descargar el idioma (requiere un clic del usuario).
 * - unsupported-pair: el motor existe, pero no con estos idiomas.
 * - unsupported: este dispositivo o navegador no tiene el motor.
 */
export type Availability = "ready" | "download" | "unsupported-pair" | "unsupported";

export interface TranslationSession {
  translate(text: string): Promise<string>;
  destroy(): void;
}

/** Contrato común: hoy lo cumple Chrome; después, ML Kit en móvil y una API en la nube. */
export interface TranslationEngine {
  id: string;
  availability(pair: LanguagePair): Promise<Availability>;
  /** onProgress informa de la descarga del idioma, de 0 a 1. */
  createSession(pair: LanguagePair, onProgress?: (loaded: number) => void): Promise<TranslationSession>;
}
