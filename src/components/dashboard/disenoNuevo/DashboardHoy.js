/**
 * Dashboard «Hoy primero» (diseño nuevo).
 *
 * Solo pinta: recibe del dashboard las transacciones, el resumen y el modo de
 * montos que YA calculó (mismas consultas, mismas cifras que la vista de
 * siempre). Las cuentas de «hoy» viven en lib/hoy.js, con pruebas.
 */

import Link from "next/link";
import { ChevronLeft, ChevronRight, ChevronDown, Minus, Plus, RefreshCw } from "lucide-react";
import {
  cuandoFue,
  dondeSeVaMas,
  fraseDelDia,
  nombrar,
  nombreParaSaludo,
  porPagar,
  porcentajeGastado,
  ultimosRegistros,
} from "../../../lib/hoy";
import { formatCurrency } from "../../../lib/utils/reportUtils";

const DIA_CORTO = { weekday: "short" };

function Tarjeta({ children, className = "" }) {
  return <section className={`rounded-3xl border border-gray-200 bg-white p-6 sm:p-7 ${className}`}>{children}</section>;
}

function ChipFecha({ fecha, cuando }) {
  const tono =
    cuando === "vencido"
      ? "bg-red-100 text-red-800"
      : cuando === "hoy"
        ? "bg-amber-100 text-amber-900"
        : "bg-gray-100 text-gray-700";
  return (
    <div className={`w-14 shrink-0 rounded-2xl py-2 text-center ${tono}`}>
      <div className="text-[11px] font-semibold uppercase">
        {cuando === "vencido" ? "Vencido" : cuando === "hoy" ? "Hoy" : fecha ? fecha.toLocaleDateString("es-MX", DIA_CORTO).replace(".", "") : "—"}
      </div>
      <div className="text-xl font-bold tabular-nums">{fecha ? fecha.getDate() : "—"}</div>
    </div>
  );
}

export default function DashboardHoy({
  user,
  hoy = new Date(),
  puedeCapturar,
  resumen,
  soloPagados,
  onCambiarModo,
  fechaMes,
  nombreMes,
  onCambiarMes,
  transaccionesTodas,
  transaccionesDelMes,
  catalogos,
  cargando,
  onActualizar,
  detalle,
}) {
  const pendientes = porPagar(transaccionesTodas, hoy);
  const ultimos = ultimosRegistros(transaccionesTodas, 5);
  const gastos = dondeSeVaMas(transaccionesDelMes, catalogos.generals, 3);
  const gastado = porcentajeGastado(resumen.entradas, resumen.salidas);
  const nombre = nombreParaSaludo(user);
  const esMesActual = fechaMes.getFullYear() === hoy.getFullYear() && fechaMes.getMonth() === hoy.getMonth();
  const mesRelativo = (delta) => new Date(fechaMes.getFullYear(), fechaMes.getMonth() + delta, 1);
  const fechaLarga = hoy.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-6">
      {/* Saludo y acciones */}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <p className="text-[15px] text-gray-600 first-letter:uppercase">{fechaLarga}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            {nombre ? `Hola, ${nombre}. ` : ""}
            {fraseDelDia(pendientes)}
          </h1>
        </div>
        {puedeCapturar && (
          <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
            <Link
              href="/admin/transacciones/nueva-entrada"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-blue-800"
            >
              <Plus className="size-5" strokeWidth={2.25} aria-hidden="true" />
              <span className="sm:hidden">Entrada</span>
              <span className="hidden sm:inline">Registrar entrada</span>
            </Link>
            <Link
              href="/admin/transacciones/nueva-salida"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gray-900 px-5 text-[15px] font-semibold text-gray-50 transition-colors hover:bg-gray-800"
            >
              <Minus className="size-5" strokeWidth={2.25} aria-hidden="true" />
              <span className="sm:hidden">Salida</span>
              <span className="hidden sm:inline">Registrar salida</span>
            </Link>
          </div>
        )}
      </div>

      {/*
        Dos columnas que no se estiran entre sí (cada tarjeta mide lo que su
        contenido): a la izquierda las listas, a la derecha el mes. En móvil las
        columnas se disuelven (contents) y el orden lo pone order-*.
      */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
        {/* Por pagar */}
        <Tarjeta className="order-1 min-w-0 lg:order-none">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-xl font-bold text-gray-900">Por pagar</h2>
            {pendientes.items.length > 0 && (
              <p className="text-[15px] text-gray-600">
                Total <span className="font-semibold text-gray-900 tabular-nums">{formatCurrency(pendientes.total)}</span>
              </p>
            )}
          </div>
          {pendientes.items.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-gray-50 px-5 py-6 text-[15px] text-gray-600">
              No hay salidas pendientes de pago. Cuando registres una sin pagarla completa, aparecerá aquí.
            </p>
          ) : (
            <ul className="mt-4">
              {pendientes.items.slice(0, 5).map(({ t, fecha, monto, cuando }) => {
                const { nombre: titulo, detalle: subtitulo } = nombrar(t, catalogos);
                return (
                  <li
                    key={t.id}
                    className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 border-t border-gray-100 py-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto_auto]"
                  >
                    <div className="row-span-2 self-start sm:row-span-1 sm:self-center">
                      <ChipFecha fecha={fecha} cuando={cuando} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-gray-900">{titulo}</p>
                      <p className="mt-0.5 truncate text-[13px] text-gray-600">
                        {subtitulo || "Salida"}
                        {t.status === "parcial" ? " · Pago parcial" : ""}
                      </p>
                    </div>
                    <p className="text-base font-bold tabular-nums text-gray-900">{formatCurrency(monto)}</p>
                    <Link
                      href={`/admin/transacciones/detalle/${t.id}`}
                      className="col-span-2 col-start-2 inline-flex min-h-10 items-center justify-self-start rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 transition-colors hover:bg-gray-50 sm:col-span-1 sm:col-start-auto"
                    >
                      {puedeCapturar ? "Registrar pago" : "Ver"}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {pendientes.items.length > 5 && (
            <Link href="/admin/transacciones/salidas" className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline">
              Ver las {pendientes.items.length} salidas pendientes →
            </Link>
          )}
        </Tarjeta>

        {/* Lo último */}
        <Tarjeta className="order-3 min-w-0 lg:order-none">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-bold text-gray-900">Lo último que se registró</h2>
            <Link href="/admin/transacciones/historial" className="whitespace-nowrap text-sm font-semibold text-blue-700 hover:underline">
              Ver todo
            </Link>
          </div>
          {ultimos.length === 0 ? (
            <p className="mt-6 text-[15px] text-gray-600">Todavía no hay movimientos registrados.</p>
          ) : (
            <ul className="mt-3">
              {ultimos.map(({ t, creado }) => {
                const entrada = t.type === "entrada";
                const { nombre: titulo } = nombrar(t, catalogos);
                return (
                  <li key={t.id} className="border-t border-gray-100 py-1">
                    <Link
                      href={`/admin/transacciones/detalle/${t.id}`}
                      className="-mx-2 flex items-center gap-3.5 rounded-2xl px-2 py-2.5 hover:bg-gray-50"
                    >
                      <span
                        className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                          entrada ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"
                        }`}
                        aria-hidden="true"
                      >
                        {entrada ? <Plus className="size-5" /> : <Minus className="size-5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-gray-900">{titulo}</span>
                        <span className="block truncate text-[13px] text-gray-600 first-letter:uppercase">
                          {cuandoFue(creado, hoy)}
                          {t.origen === "pos_sync" ? " · llegó del punto de venta" : ""}
                        </span>
                      </span>
                      <span className={`font-bold tabular-nums ${entrada ? "text-green-800" : "text-gray-900"}`}>
                        <span className="sr-only">{entrada ? "Entrada de " : "Salida de "}</span>
                        {entrada ? "+" : "−"}
                        {formatCurrency(Number(t.amount) || 0)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Tarjeta>

        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
        {/* El mes */}
        <section className="order-2 flex min-w-0 flex-col gap-5 rounded-3xl bg-primary p-6 text-primary-foreground sm:p-7 lg:order-none">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              {esMesActual && <p className="text-[13px] font-medium text-green-100">Este mes, hasta hoy</p>}
              <h2 className="text-xl font-bold first-letter:uppercase">{nombreMes}</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onCambiarMes(mesRelativo(-1))}
                aria-label="Mes anterior"
                className="flex size-10 items-center justify-center rounded-xl text-primary-foreground hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onCambiarMes(mesRelativo(1))}
                aria-label="Mes siguiente"
                className="flex size-10 items-center justify-center rounded-xl text-primary-foreground hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div role="group" aria-label="Qué montos contar" className="-mt-1 inline-flex self-start rounded-xl bg-white/10 p-1 text-sm">
            {[
              [false, "Todo lo registrado"],
              [true, "Solo lo pagado"],
            ].map(([valor, etiqueta]) => (
              <button
                key={etiqueta}
                type="button"
                aria-pressed={soloPagados === valor}
                onClick={() => onCambiarModo(valor)}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  soloPagados === valor ? "bg-white text-gray-900" : "text-green-50 hover:bg-white/10"
                }`}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <div>
            <p className="text-sm text-green-100">{resumen.balance >= 0 ? "Te quedan" : "Te faltan"}</p>
            <p className="text-4xl font-bold tracking-tight tabular-nums sm:text-5xl lg:text-4xl xl:text-5xl">{formatCurrency(Math.abs(resumen.balance))}</p>
          </div>

          {gastado !== null && (
            <div>
              <div className="h-3.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(gastado, 100)}%` }} />
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-green-50">
                {gastado <= 100 ? (
                  <>
                    {soloPagados ? "Pagaste" : "Salió"} el <strong className="text-white">{gastado}%</strong> de lo que{" "}
                    {soloPagados ? "cobraste" : "entró"}.
                  </>
                ) : (
                  <>
                    Salió <strong className="text-white">{gastado - 100}% más</strong> de lo que entró.
                  </>
                )}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <p className="text-[13px] text-green-100">{soloPagados ? "Cobrado" : "Entró"}</p>
              <p className="text-xl font-bold tabular-nums">{formatCurrency(resumen.entradas)}</p>
              <p className="text-xs text-green-100">{resumen.entradasCount} movimientos</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <p className="text-[13px] text-green-100">{soloPagados ? "Pagado" : "Salió"}</p>
              <p className="text-xl font-bold tabular-nums">{formatCurrency(resumen.salidas)}</p>
              <p className="text-xs text-green-100">{resumen.salidasCount} movimientos</p>
            </div>
          </div>

        </section>

        {/* Dónde se va más */}
        <section className="order-4 flex min-w-0 flex-col gap-4 rounded-3xl bg-gray-100 p-6 sm:p-7 lg:order-none">
          <h2 className="text-xl font-bold text-gray-900">Dónde se va más</h2>
          {gastos.items.length === 0 ? (
            <p className="text-[15px] text-gray-600">Sin salidas en {nombreMes.toLowerCase()}.</p>
          ) : (
            gastos.items.map((g) => (
              <div key={g.id}>
                <div className="flex justify-between gap-3 text-[15px]">
                  <span className="truncate font-semibold text-gray-900">{g.nombre}</span>
                  <span className="font-semibold tabular-nums text-gray-900">{formatCurrency(g.monto)}</span>
                </div>
                <div className="mt-2 h-2.5 rounded-full bg-gray-200" aria-hidden="true">
                  <div className="h-full rounded-full bg-gray-900" style={{ width: `${g.ancho}%` }} />
                </div>
                <p className="mt-1.5 text-[13px] text-gray-600">{g.porcentaje}% de lo que salió en el mes</p>
              </div>
            ))
          )}
        </section>
        </div>
      </div>

      {/* El detalle de siempre, a un clic */}
      <details className="group rounded-3xl border border-gray-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-5 sm:px-7 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-lg font-bold text-gray-900">El mes a detalle</span>
            <span className="block text-sm text-gray-600">Comparación por árbol, semana a semana y gráficas de {nombreMes.toLowerCase()}.</span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-gray-600 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-6 border-t border-gray-100 p-4 sm:p-6">
          {detalle}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onActualizar}
              disabled={cargando}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-60"
            >
              <RefreshCw className={`size-4 ${cargando ? "animate-spin" : ""}`} aria-hidden="true" />
              {cargando ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
