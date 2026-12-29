/**
 * Catálogo de cuentas · columnas General → Concepto → Subconcepto (Miller columns).
 *
 * Cada columna muestra los hijos de lo elegido en la anterior, así se ve que una
 * cuenta se arma de izquierda a derecha y en qué nivel le falta algo. En móvil se
 * ve una columna a la vez, con «Volver» a la anterior.
 *
 * Colores (globals.css): el tipo del General en entrada / salida / ambos; la
 * selección y las acciones en genérico (slate); lo que falta en ámbar (aviso).
 */

import { ArrowLeft, ChevronRight, CircleCheck, Lock, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";

export const TIPOS = {
  entrada: { etiqueta: "Entrada", clase: "bg-entrada-medio text-entrada-texto" },
  salida: { etiqueta: "Salida", clase: "bg-salida-medio text-salida-texto" },
  ambos: { etiqueta: "Ambos", clase: "bg-ambos-medio text-ambos-texto" },
};

export function InsigniaTipo({ tipo }) {
  const t = TIPOS[tipo];
  if (!t) return null;
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.clase}`}>{t.etiqueta}</span>;
}

export function Aviso({ children }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Un renglón de columna: se elige con clic; editar y eliminar van aparte (no dentro del botón). */
export function Elemento({
  nombre,
  seleccionado,
  onElegir,
  insignia,
  detalle,
  aviso,
  completo,
  bloqueado,
  conHijos = true,
  onEditar,
  onEliminar,
  motivoNoEliminar,
}) {
  return (
    <li
      className={`group relative flex items-stretch rounded-2xl border transition-colors ${
        seleccionado ? "border-generico bg-generico-suave" : "border-transparent hover:bg-gray-50"
      }`}
    >
      <button
        type="button"
        onClick={onElegir}
        aria-current={seleccionado ? "true" : undefined}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-generico"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className={`truncate text-[15px] ${seleccionado ? "font-semibold text-gray-900" : "font-medium text-gray-800"}`}>
              {nombre}
            </span>
            {bloqueado && (
              <Lock className="size-3.5 shrink-0 text-gray-400" aria-label="De la integración con punto de venta" />
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {insignia}
            {aviso ? <Aviso>{aviso}</Aviso> : detalle && <span className="text-xs text-gray-500">{detalle}</span>}
            {completo && !aviso && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-generico-texto">
                <CircleCheck className="size-3.5" aria-hidden="true" />
                Completa
              </span>
            )}
          </span>
        </span>
        {conHijos && (
          <ChevronRight
            className={`size-4 shrink-0 ${seleccionado ? "text-gray-900" : "text-gray-400"}`}
            aria-hidden="true"
          />
        )}
      </button>
      {(onEditar || onEliminar) && (
        <span className="flex items-center gap-0.5 pr-1.5 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          {onEditar && (
            <button
              type="button"
              onClick={onEditar}
              title={`Editar «${nombre}»`}
              aria-label={`Editar ${nombre}`}
              className="rounded-lg p-2 text-gray-500 hover:bg-white hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-generico"
            >
              <Pencil className="size-4" aria-hidden="true" />
            </button>
          )}
          {onEliminar && (
            <button
              type="button"
              onClick={onEliminar}
              title={motivoNoEliminar || `Eliminar «${nombre}»`}
              aria-label={`Eliminar ${nombre}`}
              className="rounded-lg p-2 text-gray-500 hover:bg-white hover:text-salida focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-generico"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          )}
        </span>
      )}
    </li>
  );
}

/** Columna con su número de nivel, el botón para agregar y su lista o estado vacío. */
export function Columna({
  paso,
  titulo,
  ayuda,
  total,
  visibleEnMovil,
  onVolver,
  volverA,
  onAgregar,
  etiquetaAgregar,
  vacio,
  children,
}) {
  const id = `columna-${paso}`;
  return (
    <section
      aria-labelledby={id}
      className={`${visibleEnMovil ? "flex" : "hidden"} min-h-[26rem] min-w-0 flex-col rounded-3xl border border-gray-200 bg-white md:flex`}
    >
      <header className="border-b border-gray-100 px-4 pb-3 pt-4">
        {onVolver && (
          <button
            type="button"
            onClick={onVolver}
            className="-ml-1 mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-gray-600 hover:text-gray-900 md:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {volverA}
          </button>
        )}
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="flex items-center gap-2.5 text-base font-semibold text-gray-900">
            <span className="flex size-6 items-center justify-center rounded-full bg-generico text-xs font-bold text-white">
              {paso}
            </span>
            {titulo}
            {total !== undefined && <span className="text-sm font-normal text-gray-500">{total}</span>}
          </h2>
          {onAgregar && (
            <button
              type="button"
              onClick={onAgregar}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-gray-300 bg-white px-2.5 text-sm font-medium text-gray-800 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-generico"
            >
              <Plus className="size-4" aria-hidden="true" />
              {etiquetaAgregar}
            </button>
          )}
        </div>
        {ayuda && <p className="mt-1.5 text-xs text-gray-500">{ayuda}</p>}
      </header>
      <div className="flex-1 overflow-y-auto p-2 md:max-h-[60vh]">
        {vacio ? <div className="flex h-full min-h-48 flex-col items-center justify-center px-6 py-8 text-center">{vacio}</div> : <ul className="space-y-1">{children}</ul>}
      </div>
    </section>
  );
}

/** Estado vacío de una columna: qué falta y, si se puede, el botón para hacerlo. */
export function Vacio({ titulo, texto, aviso = false, accion, onAccion }) {
  return (
    <>
      {aviso && <TriangleAlert className="mb-2 size-6 text-amber-600" aria-hidden="true" />}
      <p className={`text-sm font-semibold ${aviso ? "text-amber-800" : "text-gray-700"}`}>{titulo}</p>
      {texto && <p className="mt-1 max-w-xs text-sm text-gray-500">{texto}</p>}
      {accion && onAccion && (
        <button
          type="button"
          onClick={onAccion}
          className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-generico px-4 text-sm font-semibold text-white hover:bg-generico-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-generico focus-visible:ring-offset-2"
        >
          <Plus className="size-4" aria-hidden="true" />
          {accion}
        </button>
      )}
    </>
  );
}

/**
 * Ruta de la cuenta elegida: General › Concepto › Subconcepto. Cada nivel vacío
 * dice qué falta; con los tres llenos, la cuenta está lista para los movimientos.
 */
export function RutaCuenta({ general, concepto, subconcepto }) {
  const niveles = [
    { etiqueta: "General", valor: general?.name },
    { etiqueta: "Concepto", valor: concepto?.name },
    { etiqueta: "Subconcepto", valor: subconcepto?.name },
  ];
  const completa = niveles.every((n) => n.valor);
  return (
    <div className="rounded-3xl border border-gray-200 bg-white px-5 py-4">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
        {niveles.map((n, i) => (
          <li key={n.etiqueta} className="flex min-w-0 items-center gap-2">
            {i > 0 && <ChevronRight className="size-4 shrink-0 text-gray-400" aria-hidden="true" />}
            <span
              className={`flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-1.5 ${
                n.valor ? "bg-generico-suave text-gray-900" : "border border-dashed border-gray-300 text-gray-500"
              }`}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{n.etiqueta}</span>
              <span className={`truncate ${n.valor ? "font-semibold" : ""}`}>{n.valor || "—"}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2.5 text-sm">
        {completa ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-generico-texto">
            <CircleCheck className="size-4" aria-hidden="true" />
            Cuenta completa: ya se puede usar al registrar movimientos.
          </span>
        ) : (
          <span className="text-gray-600">
            {!general
              ? "Elige un General para empezar, o crea uno nuevo."
              : !concepto
              ? "Ahora elige o agrega un Concepto dentro de este General."
              : "Ahora elige o agrega un Subconcepto para completar la cuenta."}
          </span>
        )}
      </p>
    </div>
  );
}
