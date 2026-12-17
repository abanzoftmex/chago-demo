/**
 * Diseño nuevo · Análisis IA. Solo presentación: la conversación, la petición y
 * el envío viven en FinancialChatbotV2, que elige entre esta vista y la de siempre.
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUp, ChevronRight, Loader2, RotateCcw } from "lucide-react";
import EncabezadoPagina, { BotonSecundario } from "../../layout/disenoNuevo/EncabezadoPagina";
import { barrasDe, bloquesDeTexto, conNegritas, metricasDe } from "../../../lib/asistente";
import { formatCurrency } from "../../../lib/utils/formatters";

const PREGUNTAS = [
  "¿Cuál es mi balance actual?",
  "¿Cuánto gasté este mes?",
  "¿Cuáles son mis mayores gastos?",
  "¿Qué proveedor tiene el mayor gasto?",
  "¿Cuál es la tendencia de gastos en el último trimestre?",
  "Análisis de gastos por división",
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
        <Line type="linear" dataKey="valor" stroke="var(--primary)" strokeWidth={2} dot={{ r: 4, fill: "var(--primary)" }} />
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
                  <div className="h-full rounded-full bg-primary" style={{ width: `${b.ancho}%` }} />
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
      className="flex items-end gap-2 rounded-2xl border border-gray-300 bg-white p-2 pl-4 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/25"
    >
      <label htmlFor="pregunta-asistente" className="sr-only">Tu pregunta</label>
      <textarea
        id="pregunta-asistente"
        ref={textareaRef}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        onKeyDown={onTecla}
        placeholder="Pregunta por tus entradas y salidas"
        rows={1}
        disabled={cargando}
        className="min-h-11 flex-1 resize-none border-0 bg-transparent py-2.5 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-0"
        style={{ maxHeight: "120px" }}
      />
      <button
        type="submit"
        aria-label="Enviar pregunta"
        disabled={cargando || !valor.trim()}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
      >
        <ArrowUp className="size-5" aria-hidden="true" />
      </button>
    </form>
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
  const redactor = (
    <Redactor
      textareaRef={textareaRef}
      valor={pregunta}
      onCambio={onPregunta}
      onTecla={onTecla}
      onEnviar={() => onEnviar()}
      cargando={cargando}
    />
  );

  return (
    <div className="mx-auto max-w-3xl">
      <EncabezadoPagina
        titulo="Análisis IA"
        descripcion="Respuestas a partir de los movimientos registrados en tu negocio"
        acciones={
          !vacia && (
            <BotonSecundario onClick={onNueva} disabled={cargando}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Nueva conversación
            </BotonSecundario>
          )
        }
      />

      {vacia ? (
        <div className="mt-6">
          {redactor}
          <h2 className="mb-1 mt-8 text-sm font-semibold text-gray-900">Puedes empezar por aquí</h2>
          <ul className="divide-y divide-gray-200">
            {PREGUNTAS.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => onEnviar(p)}
                  className="group flex min-h-12 w-full items-center justify-between gap-4 rounded-lg py-3 text-left text-[15px] text-gray-700 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {p}
                  <ChevronRight className="size-4 shrink-0 text-gray-500 group-hover:text-primary" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-5" role="log" aria-label="Conversación">
            {conversacion.map((m) => {
              if (m.type === "user") {
                return (
                  <div key={m.id} ref={m === ultimaPregunta ? anclaRef : undefined} className="flex scroll-mt-4 justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-gray-900 px-4 py-2.5 text-[15px] text-gray-50">
                      {m.content}
                    </p>
                  </div>
                );
              }
              if (m.type === "error") {
                return (
                  <div key={m.id} className="rounded-2xl border border-red-200 bg-red-50 p-4 text-[15px] text-red-800">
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
                );
              }
              return (
                <article key={m.id} className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
                  <div className="space-y-2 text-[15px] leading-relaxed text-gray-700">
                    {bloquesDeTexto(m.content).map((b, i) => <Bloque key={i} bloque={b} />)}
                  </div>
                  <Datos data={m.data} />
                </article>
              );
            })}
            {cargando && (
              <p className="flex items-center gap-2.5 text-[15px] text-gray-600">
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                {etapa || "Revisando tus movimientos..."}
                {segundos >= 30 && <span>Puede tardar cerca de {segundos} segundos.</span>}
              </p>
            )}
          </div>
          <div className="sticky bottom-0 mt-6 bg-gray-50 pb-4 pt-2">{redactor}</div>
        </>
      )}
    </div>
  );
}
