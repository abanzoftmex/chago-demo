/**
 * Asistente financiero (diseño nuevo): de la respuesta de /api/ai/chatbot a lo
 * que se pinta. Funciones puras, sin React, para poder probarlas.
 */

const CONTEO = /n[uú]mero|cantidad|conteo|movimientos|transacciones|proveedores|conceptos|d[ií]as/i;
const PORCENTAJE = /porcentaje|%/i;
const DINERO = /gasto|ingreso|entrada|salida|balance|monto|total|promedio|saldo/i;

/** La API manda las métricas sin tipo: se deduce del nombre y, si no dice nada, del tamaño. */
export function tipoDeMetrica(etiqueta, valor) {
  if (typeof valor !== "number") return "texto";
  if (PORCENTAJE.test(etiqueta)) return "porcentaje";
  if (CONTEO.test(etiqueta)) return "conteo";
  if (DINERO.test(etiqueta)) return "dinero";
  return Math.abs(valor) > 1000 ? "dinero" : "conteo";
}

/** "totalGastos" → "Total gastos"; las etiquetas ya escritas se quedan igual. */
export function etiquetaLegible(clave) {
  const texto = String(clave);
  const separado = /\s/.test(texto)
    ? texto
    : texto.replace(/_/g, " ").replace(/([a-záéíóúñ])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
  return separado.charAt(0).toUpperCase() + separado.slice(1);
}

export function metricasDe(metrics) {
  if (!metrics) return [];
  const lista = Array.isArray(metrics)
    ? metrics.map((m) => [m.label, m.value])
    : Object.entries(metrics);
  return lista
    .filter(([, valor]) => valor !== null && valor !== undefined && typeof valor !== "object")
    .map(([clave, valor]) => ({
      etiqueta: etiquetaLegible(clave),
      valor,
      tipo: tipoDeMetrica(String(clave), valor),
    }));
}

/**
 * Barras de la respuesta: la gráfica si la hay, o la distribución. Las dos suelen
 * traer lo mismo, así que se pinta una sola. El porcentaje solo aparece si lo
 * mandó la API: recalcularlo sobre un «top 3» daría un total que no es.
 */
export function barrasDe(data) {
  const deGrafica = data?.chartData?.type !== "line" ? data?.chartData?.data : null;
  const origen = deGrafica?.length ? deGrafica : data?.percentages;
  const filas = (origen || [])
    .map((f) => ({
      etiqueta: f.label || f.name || "Sin nombre",
      valor: Number(f.value),
      porcentaje: f.percentage === undefined || f.percentage === null ? null : Number(f.percentage),
    }))
    .filter((f) => Number.isFinite(f.valor));
  const maximo = Math.max(0, ...filas.map((f) => Math.abs(f.valor)));
  return filas.map((f) => ({ ...f, ancho: maximo > 0 ? (Math.abs(f.valor) / maximo) * 100 : 0 }));
}

/** Texto con el markdown mínimo que usa la API → bloques: título, viñeta, número o párrafo. */
export function bloquesDeTexto(texto) {
  return String(texto || "")
    .split("\n")
    .map((linea) => linea.trim())
    .filter(Boolean)
    .map((linea) => {
      const titulo = linea.match(/^\*\*([^*]+):\*\*$/);
      if (titulo) return { tipo: "titulo", texto: titulo[1] };
      const numero = linea.match(/^(\d+)\.\s+(.*)$/);
      if (numero) return { tipo: "numero", numero: numero[1], texto: numero[2] };
      const vineta = linea.match(/^[*-]\s+(.*)$/);
      if (vineta) return { tipo: "vineta", texto: vineta[1] };
      return { tipo: "parrafo", texto: linea };
    });
}

/** "a **b** c" → [{texto:"a "},{texto:"b",fuerte:true},{texto:" c"}] */
export function conNegritas(texto) {
  return String(texto)
    .split(/(\*\*.+?\*\*)/g)
    .filter(Boolean)
    .map((p) =>
      p.startsWith("**") && p.endsWith("**") && p.length > 4
        ? { texto: p.slice(2, -2), fuerte: true }
        : { texto: p, fuerte: false }
    );
}
