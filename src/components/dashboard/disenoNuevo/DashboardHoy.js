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
  ultimosPagos,
  ultimosRegistros,
} from "../../../lib/hoy";
import { formatCurrency } from "../../../lib/utils/reportUtils";

const DIA_CORTO = { weekday: "short" };

/**
 * «Por pagar» (salidas con saldo pendiente) queda oculta mientras se define qué
 * hacer con ella: solo tiene sentido para quien ve «Solo pagos realizados», y con
 * «Todo lo registrado» habla de algo que esa vista no maneja. Con ella se oculta
 * también la frase del saludo («Tienes N pagos vencidos»), que sale de la misma
 * lista. El código se conserva: para volver a mostrarla, poner `true`.
 */
const MOSTRAR_POR_PAGAR = false;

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

/** Icono +/− en el color de su tipo de movimiento. */
function IconoTipo({ entrada }) {
  return (
    <span
      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
        entrada ? "bg-entrada-medio text-entrada-texto" : "bg-salida-medio text-salida-texto"
      }`}
      aria-hidden="true"
    >
      {entrada ? <Plus className="size-5" /> : <Minus className="size-5" />}
    </span>
  );
}

const estiloRenglon = "-mx-2 flex items-center gap-3.5 rounded-2xl px-2 py-2.5 hover:bg-gray-50";

/**
 * «Lo último». Con «Todo lo registrado»: los últimos movimientos capturados.
 * Con «Solo pagos realizados»: los últimos pagos capturados, uno por renglón, con el
 * total del movimiento y lo que le falta hoy (lib/hoy.js · ultimosPagos).
 */
function LoUltimo({ className, soloPagados, registros, pagos, pagosCargando, catalogos, hoy }) {
  const vacio = soloPagados ? pagos.length === 0 : registros.length === 0;
  return (
    <Tarjeta className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-bold text-gray-900">
          {soloPagados ? "Últimos pagos realizados" : "Lo último que se registró"}
        </h2>
        <Link href="/admin/transacciones/historial" className="whitespace-nowrap text-sm font-semibold text-blue-700 hover:underline">
          Ver todo
        </Link>
      </div>

      {soloPagados && pagosCargando ? (
        <ul className="mt-3" aria-busy="true" aria-label="Cargando pagos">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center gap-3.5 border-t border-gray-100 py-3.5">
              <span className="size-10 shrink-0 animate-pulse rounded-xl bg-gray-100" />
              <span className="h-4 flex-1 animate-pulse rounded bg-gray-100" />
              <span className="h-4 w-20 animate-pulse rounded bg-gray-100" />
            </li>
          ))}
        </ul>
      ) : vacio ? (
        <p className="mt-6 text-[15px] text-gray-600">
          {soloPagados ? "Todavía no hay pagos registrados." : "Todavía no hay movimientos registrados."}
        </p>
      ) : soloPagados ? (
        <ul className="mt-3">
          {pagos.map(({ p, creado, pagado, total, resta }) => {
            const entrada = p.type === "entrada";
            const { nombre: titulo } = nombrar(p, catalogos);
            return (
              <li key={p.id} className="border-t border-gray-100 py-1">
                <Link href={`/admin/transacciones/detalle/${p.transactionId}`} className={estiloRenglon}>
                  <IconoTipo entrada={entrada} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-gray-900">{titulo}</span>
                    <span className="block truncate text-[13px] text-gray-600 first-letter:uppercase">
                      {cuandoFue(creado, hoy)} · Total <span className="tabular-nums">{formatCurrency(total)}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {/* La frase en un renglón chico y la cifra debajo: así la columna
                        de montos es angosta y al nombre le queda espacio en el celular. */}
                    <span className={`block text-[12px] font-medium leading-tight ${entrada ? "text-entrada-texto" : "text-salida-texto"}`}>
                      {entrada ? "Pago recibido" : "Pago realizado"}
                    </span>
                    <span className={`block font-bold tabular-nums ${entrada ? "text-entrada-texto" : "text-salida-texto"}`}>
                      {formatCurrency(pagado)}
                    </span>
                    <span className="block text-[13px] text-gray-600">
                      {resta > 0 ? (
                        <>
                          Resta <span className="tabular-nums">{formatCurrency(resta)}</span>
                        </>
                      ) : (
                        "Liquidado"
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="mt-3">
          {registros.map(({ t, creado }) => {
            const entrada = t.type === "entrada";
            const { nombre: titulo } = nombrar(t, catalogos);
            return (
              <li key={t.id} className="border-t border-gray-100 py-1">
                <Link href={`/admin/transacciones/detalle/${t.id}`} className={estiloRenglon}>
                  <IconoTipo entrada={entrada} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-gray-900">{titulo}</span>
                    <span className="block truncate text-[13px] text-gray-600 first-letter:uppercase">
                      {cuandoFue(creado, hoy)}
                      {t.origen === "pos_sync" ? " · llegó del punto de venta" : ""}
                    </span>
                  </span>
                  <span className={`font-bold tabular-nums ${entrada ? "text-entrada-texto" : "text-salida-texto"}`}>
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
  );
}

/**
 * Textos y clases por tipo. Las clases van completas (no armadas con `${tipo}`)
 * para que Tailwind las encuentre al compilar.
 */
const TOP_POR_TIPO = {
  entrada: {
    titulo: "¿De dónde entra más el dinero?",
    tarjeta: "border-entrada-medio bg-entrada-suave",
    tinta: "text-entrada-texto",
    pista: "bg-entrada-medio",
    barra: "bg-entrada",
    conMovimientos: "con entradas",
    deLoQue: (soloPagados) => (soloPagados ? "los pagos recibidos" : "lo que entró"),
    vacio: (soloPagados) => (soloPagados ? "Sin pagos recibidos" : "Sin entradas"),
  },
  salida: {
    titulo: "¿A dónde sale más el dinero?",
    tarjeta: "border-salida-medio bg-salida-suave",
    tinta: "text-salida-texto",
    pista: "bg-salida-medio",
    barra: "bg-salida",
    conMovimientos: "con salidas",
    deLoQue: (soloPagados) => (soloPagados ? "los pagos realizados" : "lo que salió"),
    vacio: (soloPagados) => (soloPagados ? "Sin pagos realizados" : "Sin salidas"),
  },
};

/** Top 5 conceptos de un tipo en el mes (lib/hoy.js · dondeSeVaMas), en sus colores. */
function TopConceptos({ tipo, datos, soloPagados, nombreMes }) {
  const c = TOP_POR_TIPO[tipo];
  return (
    <section className={`flex min-w-0 flex-col gap-4 rounded-3xl border p-6 sm:p-7 ${c.tarjeta}`}>
      <div>
        <h2 className={`text-xl font-bold ${c.tinta}`}>{c.titulo}</h2>
        {/* «Top 5»: que no parezca que estos son todos los conceptos del mes */}
        {datos.items.length > 0 && (
          <p className={`mt-1 text-xs font-semibold uppercase tracking-wide ${c.tinta}`}>
            Top 5 conceptos
            {datos.conceptos > datos.items.length && (
              <span className="font-medium normal-case tracking-normal text-gray-600">
                {" "}
                · de {datos.conceptos} {c.conMovimientos}
              </span>
            )}
          </p>
        )}
      </div>
      {datos.items.length === 0 ? (
        <p className="text-[15px] text-gray-600">
          {c.vacio(soloPagados)} en {nombreMes.toLowerCase()}.
        </p>
      ) : (
        datos.items.map((g) => (
          <div key={g.id}>
            <div className="flex justify-between gap-3 text-[15px]">
              <span className="truncate font-semibold text-gray-900">{g.nombre}</span>
              <span className={`font-semibold tabular-nums ${c.tinta}`}>{formatCurrency(g.monto)}</span>
            </div>
            <div className={`mt-2 h-2.5 rounded-full ${c.pista}`} aria-hidden="true">
              <div className={`h-full rounded-full ${c.barra}`} style={{ width: `${g.ancho}%` }} />
            </div>
            <p className="mt-1.5 text-[13px] text-gray-600">
              {g.general ? `${g.general} · ` : ""}
              {g.porcentaje}% de {c.deLoQue(soloPagados)} en el mes
            </p>
          </div>
        ))
      )}
    </section>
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
  pagosTodos = [],
  pagosCargando = false,
  transaccionesDelMes,
  catalogos,
  cargando,
  onActualizar,
  detalle,
}) {
  const pendientes = porPagar(transaccionesTodas, hoy);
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
            {MOSTRAR_POR_PAGAR ? (
              <>
                {nombre ? `Hola, ${nombre}. ` : ""}
                {fraseDelDia(pendientes)}
              </>
            ) : nombre ? (
              `Hola, ${nombre}.`
            ) : (
              "Hola."
            )}
          </h1>
        </div>
        {puedeCapturar && (
          <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
            <Link
              href="/admin/transacciones/nueva-entrada"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-entrada px-5 text-[15px] font-semibold text-white transition-colors hover:bg-entrada-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-entrada"
            >
              <Plus className="size-5" strokeWidth={2.25} aria-hidden="true" />
              <span className="sm:hidden">Entrada</span>
              <span className="hidden sm:inline">Registrar entrada</span>
            </Link>
            <Link
              href="/admin/transacciones/nueva-salida"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-salida px-5 text-[15px] font-semibold text-white transition-colors hover:bg-salida-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-salida"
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
        contenido): a la izquierda Lo último y, debajo, ¿De dónde
        entra / a dónde sale más el dinero?; a la derecha el mes y los totales. En móvil las columnas se disuelven
        (contents) y el orden lo pone order-*.
      */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
        {/* Lo último: lo registrado o los pagos realizados, según el switch de la tarjeta del mes */}
        <LoUltimo
          className="order-3 min-w-0 lg:order-none"
          soloPagados={soloPagados}
          registros={ultimosRegistros(transaccionesTodas, 6)}
          pagos={ultimosPagos(pagosTodos, 6)}
          pagosCargando={pagosCargando}
          catalogos={catalogos}
          hoy={hoy}
        />

        {/* ¿De dónde entra / a dónde sale más el dinero? Una por tipo, lado a lado
            (en el celular, una debajo de otra). Siguen el switch del mes:
            `transaccionesDelMes` ya trae lo registrado o los pagos realizados. */}
        <div className="order-5 grid min-w-0 gap-6 sm:grid-cols-2 lg:order-none">
          <TopConceptos
            tipo="entrada"
            datos={dondeSeVaMas(transaccionesDelMes, catalogos, 5, { tipo: "entrada" })}
            soloPagados={soloPagados}
            nombreMes={nombreMes}
          />
          <TopConceptos
            tipo="salida"
            datos={dondeSeVaMas(transaccionesDelMes, catalogos, 5, { tipo: "salida" })}
            soloPagados={soloPagados}
            nombreMes={nombreMes}
          />
        </div>

        {/* Por pagar (oculta por ahora, ver MOSTRAR_POR_PAGAR) */}
        {MOSTRAR_POR_PAGAR && (
        <Tarjeta className="order-4 min-w-0 lg:order-none">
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
        )}
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
        {/* El mes: tarjeta en color genérico (no es «ganancia» ni «entradas»); el
            color lo pone el saldo (a favor = entrada, en contra = salida) y los
            totales de entradas y salidas, cada uno en su tono claro. */}
        <section className="order-1 flex min-w-0 flex-col gap-5 rounded-3xl bg-generico p-6 text-white sm:p-7 lg:order-none">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              {esMesActual && <p className="text-[13px] font-medium text-slate-300">Este mes, hasta hoy</p>}
              <h2 className="text-xl font-bold first-letter:uppercase">{nombreMes}</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onCambiarMes(mesRelativo(-1))}
                aria-label="Mes anterior"
                className="flex size-10 items-center justify-center rounded-xl text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onCambiarMes(mesRelativo(1))}
                aria-label="Mes siguiente"
                className="flex size-10 items-center justify-center rounded-xl text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Dos mitades iguales: en la tarjeta angosta (lg, 22rem) los textos no
              caben en un renglón y bajan dentro de su botón en vez de salirse. */}
          <div role="group" aria-label="Qué montos contar" className="-mt-1 grid grid-cols-2 gap-1 rounded-xl bg-white/10 p-1 text-sm">
            {[
              [false, "Todo lo registrado"],
              [true, "Solo pagos realizados"],
            ].map(([valor, etiqueta]) => (
              <button
                key={etiqueta}
                type="button"
                aria-pressed={soloPagados === valor}
                onClick={() => onCambiarModo(valor)}
                className={`rounded-lg px-3 py-1.5 text-center font-medium leading-snug transition-colors ${
                  soloPagados === valor ? "bg-white text-slate-900" : "text-slate-200 hover:bg-white/10"
                }`}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <div>
            <p className="text-sm text-slate-300">{resumen.balance >= 0 ? "Te quedan" : "Te faltan"}</p>
            <p
              className={`text-4xl font-bold tracking-tight tabular-nums sm:text-5xl lg:text-4xl xl:text-5xl ${
                resumen.balance >= 0 ? "text-entrada-claro" : "text-salida-claro"
              }`}
            >
              {formatCurrency(Math.abs(resumen.balance))}
            </p>
          </div>

          {gastado !== null && (
            <div>
              <div className="h-3.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(gastado, 100)}%` }} />
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                {soloPagados ? (
                  gastado <= 100 ? (
                    <>
                      Los pagos realizados son el <strong className="text-white">{gastado}%</strong> de los pagos recibidos.
                    </>
                  ) : (
                    <>
                      Los pagos realizados superan en <strong className="text-white">{gastado - 100}%</strong> a los pagos
                      recibidos.
                    </>
                  )
                ) : gastado <= 100 ? (
                  <>
                    Salió el <strong className="text-white">{gastado}%</strong> de lo que entró.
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
            <div className="rounded-2xl bg-entrada-suave px-4 py-3 text-entrada-texto">
              <p className="text-[13px] font-medium">{soloPagados ? "Pagos recibidos" : "Entró"}</p>
              <p className="text-xl font-bold tabular-nums">{formatCurrency(resumen.entradas)}</p>
              <p className="text-xs">{resumen.entradasCount} movimientos</p>
            </div>
            <div className="rounded-2xl bg-salida-suave px-4 py-3 text-salida-texto">
              <p className="text-[13px] font-medium">{soloPagados ? "Pagos realizados" : "Salió"}</p>
              <p className="text-xl font-bold tabular-nums">{formatCurrency(resumen.salidas)}</p>
              <p className="text-xs">{resumen.salidasCount} movimientos</p>
            </div>
          </div>

        </section>

        {/* Cuántos movimientos hubo en el mes, como en el dashboard de siempre
            (SummaryCards): transacciones con «Todo lo registrado», pagos con
            «Solo pagos realizados». El resumen ya llega contado según el switch. */}
        <Tarjeta className="order-2 min-w-0 lg:order-none">
          <h2 className="text-[15px] font-semibold text-gray-600">
            {soloPagados ? "Total de pagos" : "Total de transacciones"}
          </h2>
          <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums text-gray-900">
            {resumen.totalTransactions ?? resumen.entradasCount + resumen.salidasCount}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-entrada-medio px-3 py-1 text-entrada-texto">
              Entradas: <strong className="tabular-nums">{resumen.entradasCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-salida-medio px-3 py-1 text-salida-texto">
              Salidas: <strong className="tabular-nums">{resumen.salidasCount}</strong>
            </span>
          </div>
        </Tarjeta>
        </div>
      </div>

      {/* El detalle de siempre: abierto al llegar; quien quiera lo colapsa.
          `open` solo fija el estado inicial: React no lo vuelve a poner en cada
          render (el valor no cambia), así que si el usuario lo cierra, se queda
          cerrado hasta que vuelva a cargar la página. */}
      <details open className="group rounded-3xl border border-gray-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-5 sm:px-7 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-lg font-bold text-gray-900">El mes a detalle</span>
            <span className="block text-sm text-gray-600">Comparación por árbol, semana a semana y gráficas de {nombreMes.toLowerCase()}.</span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-gray-600 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        {/* data-ui="detalle-mes": aquí las tablas compartidas toman los tres colores base (diseno-nuevo.css) */}
        <div data-ui="detalle-mes" className="space-y-6 border-t border-gray-100 p-4 sm:p-6">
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
