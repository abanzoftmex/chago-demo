/**
 * Diseño nuevo · Análisis IA. Solo presentación: la conversación, la petición y
 * el envío viven en FinancialChatbotV2, que elige entre esta vista y la de siempre.
 *
 * En escritorio (lg) ocupa todo el ancho: las preguntas sugeridas a la izquierda y
 * el chat a la derecha, con su propio scroll y el redactor siempre abajo. En móvil,
 * una columna: el chat y, mientras está vacío, las sugerencias dentro de él.
 *
 * Color propio de la IA: degradado morado → violeta (purple-600 → violet-600) en el
 * título, el avatar del asistente y las acciones (enviar, nueva conversación). Es
 * la única sección con degradado: así se distingue del resto de la app.
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUp, ChevronRight, ReceiptText, RotateCcw, ShieldCheck, Sparkles, TrendingUp, Wallet } from "lucide-react";
import EncabezadoPagina from "../../layout/disenoNuevo/EncabezadoPagina";
import { barrasDe, bloquesDeTexto, conNegritas, metricasDe } from "../../../lib/asistente";
import { formatCurrency } from "../../../lib/utils/formatters";

const IA_FONDO = "bg-gradient-to-r from-purple-600 to-violet-600";
const IA_FONDO_HOVER = "hover:from-purple-700 hover:to-violet-700";
const IA_TEXTO = "bg-gradient-to-r from-purple-600 to-violet-600 bg-clip-text text-transparent";

const GRUPOS = [
  { titulo: "Panorama", Icono: Wallet, preguntas: ["¿Cuál es mi balance actual?", "¿Cuánto gasté este mes?"] },
  {
    titulo: "Gastos",
    Icono: ReceiptText,
    preguntas: ["¿Cuáles son mis mayores gastos?", "¿Qué proveedor tiene el mayor gasto?", "Análisis de gastos por división"],
  },
  { titulo: "Tendencias", Icono: TrendingUp, preguntas: ["¿Cuál es la tendencia de gastos en el último trimestre?"] },
];

const MAX_BARRAS = 10;

const formatos = {
  dinero: formatCurrency,
  porcentaje: (v) => `${v.toFixed(1)}%`,
  conteo: (v) => v.toLocaleString("es-MX"),
  texto: String,
};

function Texto({ children }) {
  return conNegritas(children).map((p, i) =>
    p.fuerte ? <strong key={i} className="font-semibold text-gray-900">{p.texto}</strong> : p.texto
  );
}

function Bloque({ bloque }) {
  if (bloque.tipo === "titulo") return <h3 className="pt-2 font-semibold text-gray-900">{bloque.texto}</h3>;
  if (bloque.tipo === "parrafo") return <p><Texto>{bloque.texto}</Texto></p>;
  return (
    <p className="flex gap-2.5">
      <span className="min-w-4 shrink-0 tabular-nums text-gray-500" aria-hidden={bloque.tipo === "vineta"}>
        {bloque.tipo === "numero" ? `${bloque.numero}.` : "•"}
      </span>
      <span className="min-w-0"><Texto>{bloque.texto}</Texto></span>
    </p>
  );
}

function Seccion({ titulo, children }) {
  return (
    <section className="border-t border-gray-200 pt-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-900">{titulo}</h3>
      {children}
    </section>
  );
}

const montoCorto = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  notation: "compact",
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});

function GraficaLinea({ datos }) {
  const eje = { fontSize: 12, fill: "var(--color-gray-600)" };
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={datos} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
        <XAxis dataKey="nombre" tick={eje} tickLine={false} axisLine={false} padding={{ left: 12, right: 12 }} />
        <YAxis tick={eje} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => montoCorto.format(v)} />
        <Tooltip
          formatter={(v) => [formatCurrency(v), "Monto"]}
          contentStyle={{ borderRadius: 12, borderColor: "var(--color-gray-200)", fontSize: 13 }}
        />
        <Line type="linear" dataKey="valor" stroke="var(--color-violet-600)" strokeWidth={2} dot={{ r: 4, fill: "var(--color-violet-600)" }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

function Datos({ data }) {
  if (!data) return null;
  const metricas = metricasDe(data.metrics);
  const barras = barrasDe(data);
  const linea = data.chartData?.type === "line" && data.chartData.data?.length ? data.chartData : null;
  const movimientos = data.transactions || [];
  const alcance = data.analysisScope;

  return (
    <div className="mt-5 space-y-5">
      {metricas.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-gray-200 pt-4 sm:grid-cols-3">
          {metricas.map((m) => (
            <div key={m.etiqueta} className="min-w-0">
              <dt className="text-[13px] text-gray-600">{m.etiqueta}</dt>
              <dd className="mt-0.5 break-words text-lg font-semibold sm:text-xl tabular-nums text-gray-900">{formatos[m.tipo](m.valor)}</dd>
            </div>
          ))}
        </dl>
      )}

      {linea && (
        <Seccion titulo={linea.title || "Tendencia"}>
          <GraficaLinea datos={linea.data.map((f) => ({ nombre: f.label || f.name, valor: Number(f.value) }))} />
        </Seccion>
      )}

      {barras.length > 0 && (
        <Seccion titulo={data.chartData?.title || "Distribución"}>
          <ul className="space-y-3">
            {barras.slice(0, MAX_BARRAS).map((b, i) => (
              <li key={i}>
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="min-w-0 text-gray-700">{b.etiqueta}</span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold text-gray-900">{formatCurrency(b.valor)}</span>
                    {b.porcentaje !== null && <span className="ml-2 text-gray-600">{b.porcentaje.toFixed(1)}%</span>}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-gray-100" aria-hidden="true">
                  <div className={`h-full rounded-full ${IA_FONDO}`} style={{ width: `${b.ancho}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {barras.length > MAX_BARRAS && (
            <p className="mt-3 text-[13px] text-gray-600">Se muestran {MAX_BARRAS} de {barras.length}.</p>
          )}
        </Seccion>
      )}

      {movimientos.length > 0 && (
        <Seccion titulo="Movimientos">
          <ul className="max-h-96 divide-y divide-gray-200 overflow-y-auto" tabIndex={0} aria-label="Movimientos de la respuesta">
            {movimientos.map((t, i) => (
              <li key={t.id || i} className="flex items-baseline justify-between gap-4 py-2.5 pr-2 text-sm">
                <div className="min-w-0">
                  <p className="text-gray-900">
                    {[t.concept || t.concepto, t.subconceptName].filter(Boolean).join(" › ") || "Sin concepto"}
                  </p>
                  <p className="text-[13px] text-gray-600">
                    {t.type === "salida" ? "Salida" : "Entrada"} · {t.dateString || new Date(t.date).toLocaleDateString("es-MX")}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-gray-900">{formatCurrency(t.amount)}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {alcance && (
        <p className="border-t border-gray-200 pt-3 text-[13px] text-gray-600">
          Basado en {alcance.transactionsAnalyzed}{" "}
          {alcance.transactionsAnalyzed === 1 ? "movimiento" : "movimientos"}
          {alcance.periodo ? ` de ${alcance.periodo}` : ""}
          {alcance.isLimited && ". Es una vista parcial: hay más movimientos que no entraron en el análisis"}
        </p>
      )}
    </div>
  );
}

function Redactor({ textareaRef, valor, onCambio, onTecla, onEnviar, cargando }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onEnviar();
      }}
      className="flex items-end gap-2 rounded-2xl border border-gray-300 bg-white p-2 pl-4 shadow-sm focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-500/20"
    >
      <label htmlFor="pregunta-asistente" className="sr-only">Tu pregunta</label>
      <textarea
        id="pregunta-asistente"
        ref={textareaRef}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        onKeyDown={onTecla}
        placeholder="Pregúntale a la IA por tus entradas y salidas…"
        rows={1}
        disabled={cargando}
        className="min-h-11 flex-1 resize-none border-0 bg-transparent py-2.5 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-0"
        style={{ maxHeight: "120px" }}
      />
      <button
        type="submit"
        aria-label="Enviar pregunta"
        disabled={cargando || !valor.trim()}
        className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-none disabled:bg-gray-200 disabled:text-gray-500 disabled:shadow-none ${IA_FONDO} ${IA_FONDO_HOVER}`}
      >
        <ArrowUp className="size-5" aria-hidden="true" />
      </button>
    </form>
  );
}

function AvatarIA({ grande = false }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-2xl text-white shadow-sm shadow-violet-500/30 ${IA_FONDO} ${
        grande ? "size-14" : "size-9"
      }`}
      aria-hidden="true"
    >
      <Sparkles className={grande ? "size-7" : "size-[18px]"} />
    </span>
  );
}

/** Preguntas sugeridas, por tema. `compacta`: dentro del chat vacío, en móvil. */
function Sugerencias({ onElegir, deshabilitado, compacta = false }) {
  return (
    <div className={compacta ? "space-y-4" : "space-y-5"}>
      {GRUPOS.map(({ titulo, Icono, preguntas }) => (
        <section key={titulo} aria-label={titulo}>
          <h3 className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            <Icono className="size-3.5 text-violet-600" aria-hidden="true" />
            {titulo}
          </h3>
          <ul className="space-y-1.5">
            {preguntas.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => onElegir(p)}
                  disabled={deshabilitado}
                  className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-left text-sm text-gray-700 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {p}
                  <ChevronRight className="size-4 shrink-0 text-gray-400 group-hover:text-violet-600" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Pensando({ etapa, segundos }) {
  return (
    <div className="flex items-start gap-3" role="status">
      <AvatarIA />
      <div className="rounded-2xl rounded-tl-md border border-violet-100 bg-violet-50/60 px-4 py-3 text-[15px] text-gray-700">
        <span className="flex items-center gap-2.5">
          <span className="flex gap-1" aria-hidden="true">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="size-1.5 animate-bounce rounded-full bg-violet-500 motion-reduce:animate-none"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </span>
          {etapa || "Analizando tus movimientos…"}
        </span>
        {segundos >= 30 && <span className="mt-1 block text-sm text-gray-500">Puede tardar cerca de {segundos} segundos.</span>}
      </div>
    </div>
  );
}

export default function AsistenteFinanciero({
  conversacion,
  cargando,
  etapa,
  segundos,
  pregunta,
  onPregunta,
  onTecla,
  onEnviar,
  onNueva,
  textareaRef,
  anclaRef,
}) {
  const vacia = conversacion.length === 0;
  const ultimaPregunta = conversacion.findLast((m) => m.type === "user");

  return (
    <div>
      <EncabezadoPagina
        // El icono con el degradado sale de la ruta (tipo «ia», lib/navegacion.js).
        titulo={<span className={IA_TEXTO}>Análisis IA</span>}
        descripcion="Pregúntale a la inteligencia artificial: responde con los movimientos registrados en tu negocio"
        acciones={
          !vacia && (
            <button
              type="button"
              onClick={onNueva}
              disabled={cargando}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm shadow-violet-500/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${IA_FONDO} ${IA_FONDO_HOVER}`}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Nueva conversación
            </button>
          )
        }
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(17rem,22rem)_1fr]">
        {/* Izquierda (solo escritorio): preguntas sugeridas, siempre a mano */}
        <aside className="hidden lg:block" aria-label="Preguntas sugeridas">
          <div className="sticky top-0 space-y-4">
            <div className="rounded-3xl border border-gray-200 bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-900">
                <Sparkles className="size-4 text-violet-600" aria-hidden="true" />
                Prueba con estas preguntas
              </h2>
              <Sugerencias onElegir={onEnviar} deshabilitado={cargando} />
            </div>
            <p className="flex gap-2.5 rounded-2xl bg-violet-50 px-4 py-3 text-[13px] leading-relaxed text-violet-900">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-violet-600" aria-hidden="true" />
              La IA solo lee tus movimientos para responder: no cambia ningún dato.
            </p>
          </div>
        </aside>

        {/* Derecha: el chat. En escritorio tiene su propio scroll y el redactor queda fijo abajo. */}
        <section
          aria-label="Chat con la IA"
          className="flex min-w-0 flex-col rounded-3xl border border-gray-200 bg-white lg:h-[calc(100dvh-15rem)] lg:min-h-[34rem]"
        >
          <div className="flex-1 px-4 py-5 sm:px-6 lg:overflow-y-auto" role="log" aria-label="Conversación">
            {vacia ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <AvatarIA grande />
                <h2 className="mt-4 text-xl font-semibold text-gray-900">¿Qué quieres saber de tu negocio?</h2>
                <p className="mt-1.5 max-w-md text-[15px] text-gray-600">
                  Escribe tu pregunta como se la harías a tu contador. La IA revisa tus entradas y salidas y te responde
                  con cifras y gráficas.
                </p>
                <div className="mt-6 w-full max-w-md text-left lg:hidden">
                  <Sugerencias onElegir={onEnviar} deshabilitado={cargando} compacta />
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {conversacion.map((m) => {
                  if (m.type === "user") {
                    return (
                      <div key={m.id} ref={m === ultimaPregunta ? anclaRef : undefined} className="flex scroll-mt-4 justify-end">
                        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-gray-900 px-4 py-2.5 text-[15px] text-gray-50">
                          {m.content}
                        </p>
                      </div>
                    );
                  }
                  if (m.type === "error") {
                    return (
                      <div key={m.id} className="flex items-start gap-3">
                        <AvatarIA />
                        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-red-200 bg-red-50 p-4 text-[15px] text-red-800">
                          <p>No se pudo obtener la respuesta. Tus datos no cambiaron.</p>
                          {m === conversacion.at(-1) && ultimaPregunta && (
                            <button
                              type="button"
                              onClick={() => onEnviar(ultimaPregunta.content)}
                              className="mt-2 min-h-9 font-semibold underline underline-offset-4 hover:text-red-900"
                            >
                              Preguntar de nuevo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className="flex items-start gap-3">
                      <AvatarIA />
                      <article className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-gray-200 bg-white p-4 sm:p-5">
                        <p className={`mb-2 text-xs font-semibold uppercase tracking-wide ${IA_TEXTO}`}>Análisis IA</p>
                        <div className="space-y-2 text-[15px] leading-relaxed text-gray-700">
                          {bloquesDeTexto(m.content).map((b, i) => <Bloque key={i} bloque={b} />)}
                        </div>
                        <Datos data={m.data} />
                      </article>
                    </div>
                  );
                })}
                {cargando && <Pensando etapa={etapa} segundos={segundos} />}
              </div>
            )}
          </div>
          <div className="sticky bottom-0 rounded-b-3xl border-t border-gray-100 bg-white p-3 sm:p-4 lg:static">
            <Redactor
              textareaRef={textareaRef}
              valor={pregunta}
              onCambio={onPregunta}
              onTecla={onTecla}
              onEnviar={() => onEnviar()}
              cargando={cargando}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
