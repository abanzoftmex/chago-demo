import { useCallback, useEffect, useState } from "react";
import { VERSION_LOCAL, hayVersionNueva } from "../version";

const CADA_MS = 5 * 60 * 1000;
const PRIMERA_MS = 30 * 1000;
const POSPONER_MS = 30 * 60 * 1000;

async function versionPublicada() {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    return res.ok ? (await res.json()).version : null;
  } catch {
    return null; // sin red: se vuelve a preguntar después
  }
}

/**
 * ¿Se publicó una versión distinta de la que tiene abierta esta pestaña?
 * Pregunta cada 5 minutos y al volver a la pestaña. `posponer` esconde el aviso
 * media hora; nunca recarga por su cuenta, para no perder lo que se captura.
 */
export function useVersionNueva() {
  const [hayNueva, setHayNueva] = useState(false);
  const [pospuesto, setPospuesto] = useState(false);

  useEffect(() => {
    if (!VERSION_LOCAL || hayNueva) return;

    let cancelado = false;
    let ultima = Date.now();
    const verificar = async () => {
      ultima = Date.now();
      const publicada = await versionPublicada();
      if (!cancelado && hayVersionNueva(VERSION_LOCAL, publicada)) setHayNueva(true);
    };
    // Con la pestaña en segundo plano el navegador frena los temporizadores
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - ultima > PRIMERA_MS) verificar();
    };

    const primera = setTimeout(verificar, PRIMERA_MS);
    const intervalo = setInterval(verificar, CADA_MS);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      cancelado = true;
      clearTimeout(primera);
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [hayNueva]);

  useEffect(() => {
    if (!pospuesto) return;
    const t = setTimeout(() => setPospuesto(false), POSPONER_MS);
    return () => clearTimeout(t);
  }, [pospuesto]);

  const posponer = useCallback(() => setPospuesto(true), []);
  return { avisar: hayNueva && !pospuesto, posponer };
}
