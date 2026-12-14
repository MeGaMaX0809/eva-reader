/** Idiomas que se ofrecen en la interfaz. Cada motor confirma después si admite la combinación. */
export const LANGUAGES = [
  ["es", "Español"],
  ["en", "Inglés"],
  ["fr", "Francés"],
  ["pt", "Portugués"],
  ["it", "Italiano"],
  ["de", "Alemán"],
  ["nl", "Neerlandés"],
  ["pl", "Polaco"],
  ["ru", "Ruso"],
  ["uk", "Ucraniano"],
  ["tr", "Turco"],
  ["ar", "Árabe"],
  ["he", "Hebreo"],
  ["hi", "Hindi"],
  ["ja", "Japonés"],
  ["ko", "Coreano"],
  ["zh", "Chino simplificado"],
  ["zh-Hant", "Chino tradicional"],
  ["vi", "Vietnamita"],
] as const;

/** Convierte lo que declara el libro ("en-US", "zh-TW") en un código de la lista, o "" si no se reconoce. */
export function normalizeLanguage(code: string): string {
  const value = code.trim().toLowerCase().replace("_", "-");
  if (/^zh-(hant|tw|hk|mo)/.test(value)) return "zh-Hant";
  const base = value.split("-")[0];
  return LANGUAGES.find(([c]) => c === base)?.[0] ?? "";
}

export function languageName(code: string): string {
  return LANGUAGES.find(([c]) => c === code)?.[1] ?? code;
}
