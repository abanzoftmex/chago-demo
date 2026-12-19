/**
 * Diseño nuevo · encabezado de página (Movimientos, Historial, formularios).
 *
 * Sustituye a los recuadros de color de cada página SOLO con el diseño nuevo;
 * cada página decide con useDisenoNuevo() y conserva su encabezado de siempre en
 * la otra rama. Sin color de página: el título manda y la acción principal
 * lleva el color de lo que hace (entrada = pino, salida = tinta).
 */

import { ArrowLeft } from "lucide-react";

export function BotonPrincipal({ tipo = "entrada", onClick, children, ...props }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
        tipo === "entrada"
          ? "bg-primary text-primary-foreground hover:bg-blue-800"
          : "bg-gray-900 text-gray-50 hover:bg-gray-800"
      }`}
      {...props}
    >
      {children}
    </button>
  );
}

export function BotonSecundario({ onClick, children, ...props }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
      {...props}
    >
      {children}
    </button>
  );
}

export default function EncabezadoPagina({ titulo, descripcion, detalle, selectorMes, acciones, onVolver }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {onVolver && (
          <button
            type="button"
            onClick={onVolver}
            className="-ml-1 mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Volver
          </button>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">{titulo}</h1>
          {selectorMes}
        </div>
        {(descripcion || detalle) && (
          <p className="mt-1.5 text-[15px] text-gray-600">
            {descripcion}
            {descripcion && detalle ? " · " : ""}
            {detalle}
          </p>
        )}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2.5">{acciones}</div>}
    </header>
  );
}
