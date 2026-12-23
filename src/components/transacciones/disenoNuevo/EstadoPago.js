/**
 * Diseño nuevo · estado de pago en una fila de tabla.
 *
 * Sustituye a las tres etiquetas apiladas (estado + «Pagado: $X» + «Saldo
 * pendiente: $Y»). El texto dice el estado (el punto de color solo lo acompaña);
 * el detalle de cuánto falta solo aparece cuando aporta algo: en un pago parcial.
 * En «pendiente» el total ya está en la columna Monto.
 */

const ESTADOS = {
  pendiente: { etiqueta: "Pendiente", punto: "bg-red-600" },
  parcial: { etiqueta: "Parcial", punto: "bg-amber-500" },
  pagado: { etiqueta: "Pagado", punto: "bg-green-600" },
};

export default function EstadoPago({ status, total, pagado, restante, formatCurrency }) {
  const { etiqueta, punto } = ESTADOS[status] ?? ESTADOS.pendiente;
  const conDetalle = status === "parcial" && typeof restante === "number" && restante > 0 && total > 0;
  const avance = conDetalle ? Math.min(100, Math.max(0, (pagado / total) * 100)) : 0;

  return (
    <div className="min-w-[7.5rem]">
      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-gray-900">
        <span className={`size-2 shrink-0 rounded-full ${punto}`} aria-hidden="true" />
        {etiqueta}
      </span>
      {conDetalle && (
        <div className="mt-1.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-gray-200" aria-hidden="true">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${avance}%` }} />
          </div>
          <p className="mt-1 text-xs tabular-nums text-gray-600">Falta {formatCurrency(restante)}</p>
        </div>
      )}
    </div>
  );
}


/**
 * Resumen de estados arriba de la tabla, con los mismos puntos que cada fila.
 *
 * Con `onSeleccionar` cada contador es un botón que filtra la tabla, y se agrega
 * «Todos» (`total`: todo lo que pasa la búsqueda, incluidas las anuladas, que no
 * caen en ningún estado). `seleccion`: "todos" | "pendiente" | "parcial" | "pagado".
 * Los conteos no cambian al filtrar: son de la lista completa, para saber a dónde ir.
 */
export function ContadoresEstado({
  pendiente = 0,
  parcial = 0,
  pagado = 0,
  masculino = false,
  total,
  seleccion = "todos",
  onSeleccionar,
}) {
  const cuentas = { pendiente, parcial, pagado };
  const CONTADORES = [
    ["pendiente", "pendiente", "pendientes"],
    ["parcial", "parcial", "parciales"],
    ["pagado", masculino ? "pagado" : "pagada", masculino ? "pagados" : "pagadas"],
  ];

  if (onSeleccionar) {
    const boton = (activo) =>
      `inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-generico focus-visible:ring-offset-1 ${
        activo
          ? "border-transparent bg-generico text-white"
          : "border-gray-200 bg-white text-gray-700 hover:bg-gray-100 hover:text-gray-900"
      }`;
    return (
      <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={seleccion === "todos"} onClick={() => onSeleccionar("todos")} className={boton(seleccion === "todos")}>
          <span className="font-semibold tabular-nums">{total ?? pendiente + parcial + pagado}</span>
          {masculino ? "todos" : "todas"}
        </button>
        {CONTADORES.map(([clave, singular, plural]) => {
          const activo = seleccion === clave;
          return (
            <button key={clave} type="button" aria-pressed={activo} onClick={() => onSeleccionar(clave)} className={boton(activo)}>
              <span className={`size-2 rounded-full ${ESTADOS[clave].punto}`} aria-hidden="true" />
              <span className="font-semibold tabular-nums">{cuentas[clave]}</span>
              {cuentas[clave] === 1 ? singular : plural}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-gray-700" aria-label="Resumen por estado">
      {CONTADORES.map(([clave, singular, plural]) => (
        <li key={clave} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className={`size-2 rounded-full ${ESTADOS[clave].punto}`} aria-hidden="true" />
          <span className="font-semibold tabular-nums text-gray-900">{cuentas[clave]}</span>
          {cuentas[clave] === 1 ? singular : plural}
        </li>
      ))}
    </ul>
  );
}
