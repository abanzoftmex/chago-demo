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
