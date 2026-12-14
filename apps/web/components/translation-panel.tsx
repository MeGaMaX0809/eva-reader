"use client";

import { LANGUAGES } from "@entrelineas/translation";
import { useState } from "react";
import type { useTranslation } from "./use-translation";

export function TranslationPanel({ translation }: { translation: ReturnType<typeof useTranslation> }) {
  const { pair, changePair, valid, availability, phase, error, start, stop, download } = translation;
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState(false);

  const state = phase.name === "running" ? phase.state : null;
  const working =
    phase.name === "loading-language" || state?.status === "preparing" || state?.status === "translating";
  const blocked = availability === "unsupported" || availability === "unsupported-pair";

  async function save() {
    setExporting(true);
    setNotice("");
    try {
      const untranslated = await download();
      setNotice(
        untranslated ? `Descargado. Párrafos que siguen en el idioma original: ${untranslated}.` : "Libro descargado.",
      );
    } catch {
      setNotice("No se pudo crear el archivo. Vuelve a intentarlo.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <LanguageSelect
          label="Del"
          value={pair.source}
          disabled={working}
          onChange={(source) => changePair({ ...pair, source })}
        />
        <LanguageSelect
          label="Al"
          value={pair.target}
          disabled={working}
          onChange={(target) => changePair({ ...pair, target })}
        />
      </div>

      {!pair.source && <p>El libro no indica su idioma. Elígelo para poder traducirlo.</p>}
      {pair.source !== "" && pair.source === pair.target && <p>Elige dos idiomas distintos.</p>}
      {availability === "unsupported" && (
        <p>
          Este navegador no incluye traductor. Para traducir, abre esta página en Chrome desde una computadora. Puedes
          seguir leyendo el original aquí.
        </p>
      )}
      {availability === "unsupported-pair" && <p>El traductor no admite esta combinación de idiomas.</p>}
      {availability === "download" && phase.name === "idle" && (
        <p className="text-muted">La primera vez se descarga el idioma. Después funciona sin conexión.</p>
      )}

      {phase.name === "loading-language" && (
        <Progress label="Preparando el idioma" value={phase.loaded} />
      )}
      {state?.status === "preparing" && <p>Analizando el libro…</p>}
      {state && state.total > 0 && (
        <Progress label={state.status === "done" ? "Traducción terminada" : "Traduciendo"} value={state.done / state.total} />
      )}
      {state?.status === "done" && state.failed > 0 && (
        <p>Párrafos que no se pudieron traducir: {state.failed}. Puedes volver a intentarlo.</p>
      )}
      {(error || state?.status === "error") && (
        <p role="alert" className="text-danger">
          {error || "El traductor dejó de responder. Lo traducido está guardado: puedes continuar."}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {working ? (
          <button className="btn" onClick={stop}>
            Pausar
          </button>
        ) : (
          (state?.status !== "done" || state.failed > 0) && (
            <button className="btn btn-primary" disabled={!valid || !availability || blocked} onClick={() => void start()}>
              {state ? "Reintentar" : "Traducir libro"}
            </button>
          )
        )}
        <button className="btn" disabled={state?.status !== "done" || exporting} onClick={() => void save()}>
          {exporting ? "Creando el EPUB…" : "Descargar EPUB"}
        </button>
      </div>
      {state?.status !== "done" && !blocked && (
        <p className="text-muted">La descarga se activa al terminar la traducción.</p>
      )}
      <p role="status">{notice}</p>
    </div>
  );
}

function Progress({ label, value }: { label: string; value: number }) {
  const percent = Math.floor(value * 100);
  return (
    <div>
      <p className="mb-1 flex justify-between">
        {label}
        <span className="tabular-nums">{percent} %</span>
      </p>
      <progress aria-label={label} className="progress" value={percent} max={100} />
    </div>
  );
}

interface LanguageSelectProps {
  label: string;
  value: string;
  disabled: boolean;
  onChange(value: string): void;
}

function LanguageSelect({ label, value, disabled, onChange }: LanguageSelectProps) {
  return (
    <label className="block">
      <span className="mb-1 block">{label}</span>
      <select className="field w-full" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {!value && <option value="">Elegir…</option>}
        {LANGUAGES.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
