import { useState } from "react";
import { useRouter } from "next/router";
import { RefreshCw } from "lucide-react";
import { useVersionNueva } from "../lib/hooks/useVersionNueva";
import { seAvisaEn } from "../lib/version";

/**
 * Aviso de versión nueva con recarga de un clic. Abajo al centro porque los
 * toasts salen abajo a la derecha, y con z-40 para no tapar los diálogos (z-50).
 */
export default function AvisoVersionNueva() {
  const { pathname } = useRouter();
  const { avisar, posponer } = useVersionNueva();
  const [recargando, setRecargando] = useState(false);

  if (!avisar || !seAvisaEn(pathname)) return null;

  const recargar = () => {
    setRecargando(true);
    window.location.reload();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-xl flex-col gap-3 rounded-2xl bg-gray-900 p-4 text-white shadow-2xl ring-1 ring-white/10 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Hay una versión nueva</p>
          <p className="mt-0.5 text-sm text-gray-300">Guarda lo que estés capturando y actualiza para evitar errores.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={posponer}
            disabled={recargando}
            className="min-h-11 flex-1 rounded-xl px-3 text-sm font-medium text-gray-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white sm:flex-none"
          >
            Más tarde
          </button>
          <button
            type="button"
            onClick={recargar}
            disabled={recargando}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-70 sm:flex-none"
          >
            <RefreshCw className={`size-4 ${recargando ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            {recargando ? "Actualizando…" : "Actualizar ahora"}
          </button>
        </div>
      </div>
    </div>
  );
}
