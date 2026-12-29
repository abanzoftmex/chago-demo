/**
 * Diseño nuevo · detalle de una transacción.
 *
 * Solo presentación: la página (pages/admin/transacciones/detalle/[id].js) carga
 * los datos y conserva toda la lógica y sus diálogos (eliminar, adjuntos, cuentas
 * del proveedor); aquí llegan ya resueltos junto con los manejadores.
 *
 * Orden de lectura: qué es → cuánto y cuánto falta (con la acción de pagar a la
 * mano) → los pagos → los datos de captura, una sola vez cada uno.
 */

import { Eye, Paperclip, Plus, Trash } from "lucide-react";
import PaymentManager from "../../forms/PaymentManager";
import EncabezadoPagina, { BotonPrincipal, BotonSecundario } from "../../layout/disenoNuevo/EncabezadoPagina";

const ESTADOS = {
  pagado: { etiqueta: "Pagado", clase: "bg-green-100 text-green-800" },
  parcial: { etiqueta: "Pago parcial", clase: "bg-amber-100 text-amber-900" },
  pendiente: { etiqueta: "Pendiente", clase: "bg-red-100 text-red-800" },
};

function Estado({ status }) {
  const { etiqueta, clase } = ESTADOS[status] ?? ESTADOS.pendiente;
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold ${clase}`}>{etiqueta}</span>;
}

function Dato({ etiqueta, children }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-t border-gray-100 py-3 first:border-t-0 first:pt-0">
      <dt className="text-sm text-gray-600">{etiqueta}</dt>
      <dd className="break-words text-sm font-medium text-gray-900">{children}</dd>
    </div>
  );
}

export default function DetalleTransaccion({
  id,
  transaction,
  general,
  concept,
  subconcept,
  provider,
  metricas,
  formatCurrency,
  formatDate,
  formatDateTime,
  puedeRegistrarPago,
  puedeEliminar,
  eliminando,
  abrirPago,
  onRegistrarPago,
  onPaymentUpdate,
  onVolver,
  onEliminar,
  onVerCuentas,
  onAgregarArchivos,
  subiendoArchivos,
  onVerArchivo,
  onEliminarArchivo,
}) {
  const entrada = transaction.type === "entrada";
  const tipo = entrada ? "Entrada" : "Salida";
  const titulo = subconcept?.name || concept?.name || provider?.name || tipo;
  const ruta = [tipo, general?.name, concept?.name].filter(Boolean).join(" · ");
  const adjuntos = Array.isArray(transaction.attachments) ? transaction.attachments : [];
  // El estado guardado manda: una transacción marcada como pagada no invita a pagarla
  // otra vez aunque sus pagos no estén registrados uno por uno (p. ej. del punto de venta).
  const pagada = transaction.status === "pagado" || metricas.remaining <= 0;
  const verbo = entrada ? "Pago recibido" : "Pago realizado";

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        tipoIcono={entrada ? "entrada" : "salida"}
        onVolver={onVolver}
        titulo={titulo}
        descripcion={ruta}
        detalle={formatDate(transaction.date)}
        acciones={
          puedeEliminar && (
            <BotonSecundario onClick={onEliminar} disabled={eliminando}>
              <Trash className="size-4 text-red-700" aria-hidden="true" />
              {eliminando ? "Eliminando…" : "Eliminar"}
            </BotonSecundario>
          )
        }
      />

      {transaction.locked && (
        <div className="rounded-2xl border border-gray-200 bg-gray-100 px-5 py-4 text-[15px] text-gray-800">
          <p className="font-semibold text-gray-900">
            {entrada ? "Esta entrada viene del punto de venta" : "Esta salida viene del punto de venta"}
          </p>
          <p className="mt-1">
            {entrada
              ? "Se generó al cobrar una venta y no se puede editar ni eliminar aquí. Si algo cambió, cancela esa venta en el punto de venta: la entrada se anula sola."
              : "Se generó al surtir el almacén y no se puede editar ni eliminar aquí. Si algo cambió, anula ese movimiento en el punto de venta: la salida se anula sola."}
          </p>
        </div>
      )}

      {/* Cuánto y cuánto falta */}
      <section className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-gray-600">Monto de la {tipo.toLowerCase()}</p>
              <Estado status={transaction.status} />
            </div>
            <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums text-gray-900 sm:text-5xl">
              {formatCurrency(transaction.amount || 0)}
            </p>
          </div>
          {puedeRegistrarPago && !pagada && (
            <BotonPrincipal tipo={entrada ? "entrada" : "salida"} onClick={onRegistrarPago}>
              <Plus className="size-5" strokeWidth={2.25} aria-hidden="true" />
              {entrada ? "Registrar pago recibido" : "Registrar pago realizado"}
            </BotonPrincipal>
          )}
        </div>

        <div className="mt-6">
          <div
            className="h-3 overflow-hidden rounded-full bg-gray-100"
            role="progressbar"
            aria-label={`${verbo} ${Math.round(metricas.progress)}%`}
            aria-valuenow={Math.round(metricas.progress)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={`h-full rounded-full ${entrada ? "bg-entrada" : "bg-salida"}`} style={{ width: `${metricas.progress}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[15px]">
            <p className="text-gray-600">
              {verbo} <span className="font-semibold tabular-nums text-gray-900">{formatCurrency(metricas.paid)}</span>
              <span className="text-gray-500"> · {Math.round(metricas.progress)}%</span>
            </p>
            <p className="text-gray-600">
              {pagada ? (
                <span className="font-semibold text-green-800">Liquidada</span>
              ) : (
                <>
                  Falta <span className="font-semibold tabular-nums text-gray-900">{formatCurrency(metricas.remaining)}</span>
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
        {/* Pagos */}
        <section className="min-w-0 rounded-3xl border border-gray-200 bg-white p-6 sm:p-7">
          <PaymentManager
            transactionId={id}
            onPaymentUpdate={onPaymentUpdate}
            provider={provider}
            transaction={transaction}
            titulo="Pagos"
            ocultarResumen
            ocultarBotonRegistrar
            abrirFormulario={abrirPago}
          />
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          {/* Datos de captura, una vez cada uno */}
          <section className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-7">
            <h2 className="mb-4 text-lg font-bold text-gray-900">Datos</h2>
            <dl>
              {provider && (
                <Dato etiqueta="Proveedor">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {provider.name}
                    <button
                      type="button"
                      onClick={onVerCuentas}
                      className="text-sm font-semibold text-blue-700 hover:underline"
                    >
                      Ver cuentas
                    </button>
                  </span>
                </Dato>
              )}
              <Dato etiqueta="General">{general?.name || "Sin especificar"}</Dato>
              <Dato etiqueta="Concepto">{concept?.name || "Sin especificar"}</Dato>
              <Dato etiqueta="Subconcepto">{subconcept?.name || "Sin especificar"}</Dato>
              <Dato etiqueta="Fecha">{formatDate(transaction.date)}</Dato>
              {transaction.description && <Dato etiqueta="Descripción">{transaction.description}</Dato>}
              {transaction.reference && <Dato etiqueta="Referencia">{transaction.reference}</Dato>}
              {transaction.paymentMethod && <Dato etiqueta="Método de pago">{transaction.paymentMethod}</Dato>}
              {transaction.notes && <Dato etiqueta="Notas">{transaction.notes}</Dato>}
              <Dato etiqueta="Registrada">{formatDateTime(transaction.createdAt)}</Dato>
            </dl>
          </section>

          {/* Adjuntos */}
          <section className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900">
                Adjuntos
                {adjuntos.length > 0 && <span className="ml-2 text-sm font-medium text-gray-500">{adjuntos.length}</span>}
              </h2>
              <BotonSecundario onClick={onAgregarArchivos} disabled={subiendoArchivos}>
                <Plus className="size-4" aria-hidden="true" />
                Agregar
              </BotonSecundario>
            </div>
            {adjuntos.length === 0 ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-gray-600">
                <Paperclip className="size-4" aria-hidden="true" />
                Sin archivos. Sube la factura o el comprobante.
              </p>
            ) : (
              <ul className="mt-3">
                {adjuntos.map((archivo, i) => (
                  <li key={archivo.fileUrl || i} className="flex items-center gap-3 border-t border-gray-100 py-3 first:border-t-0">
                    <Paperclip className="size-4 shrink-0 text-gray-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900" title={archivo.fileName}>
                      {archivo.fileName}
                    </span>
                    <button
                      type="button"
                      data-ui="accion-fila"
                      onClick={() => onVerArchivo(archivo.fileUrl)}
                      className="p-2"
                      aria-label={`Ver ${archivo.fileName}`}
                    >
                      <Eye className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-ui="accion-fila-peligro"
                      onClick={() => onEliminarArchivo(archivo)}
                      className="p-2"
                      aria-label={`Eliminar ${archivo.fileName}`}
                    >
                      <Trash className="size-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
