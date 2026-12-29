/**
 * Catálogo de cuentas: General → Concepto → Subconcepto.
 *
 * Una cuenta solo sirve en los movimientos cuando tiene sus tres niveles: un
 * Subconcepto, dentro de un Concepto, dentro de un General. Aquí se arma el árbol
 * a partir de las tres colecciones (sin Firestore) y se marca lo que falta para
 * completarlo, para que la pantalla de columnas (pages/admin/catalogos/cuentas.js)
 * lo muestre.
 */

const porNombre = (a, b) =>
  (a.name || "").localeCompare(b.name || "", "es", { sensitivity: "base", numeric: true });

const agrupar = (lista, clave) => {
  const mapa = new Map();
  for (const item of lista) {
    const k = item[clave];
    if (!k) continue;
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(item);
  }
  return mapa;
};

/**
 * @param {{ generales?: object[], conceptos?: object[], subconceptos?: object[] }} catalogos
 *   Activos, como los devuelven los services (getAll).
 * @returns {{
 *   generales: Array<object & { conceptos: object[], completo: boolean, conceptosIncompletos: number, cuentas: number }>,
 *   huerfanos: { conceptos: object[], subconceptos: object[] },
 *   resumen: { cuentas: number, generales: number, generalesIncompletos: number, conceptosIncompletos: number, huerfanos: number }
 * }}
 * - concepto.completo: tiene al menos un subconcepto.
 * - general.completo: tiene conceptos y todos están completos.
 * - huerfanos: conceptos cuyo General ya no existe (o nunca tuvo) y subconceptos
 *   cuyo Concepto ya no existe. No se pueden usar hasta reasignarlos.
 */
export function construirArbol({ generales = [], conceptos = [], subconceptos = [] } = {}) {
  const idsGenerales = new Set(generales.map((g) => g.id));
  const idsConceptos = new Set(conceptos.map((c) => c.id));
  const conceptosPorGeneral = agrupar(conceptos, "generalId");
  const subsPorConcepto = agrupar(subconceptos, "conceptId");

  const conRamas = (c) => {
    const subs = [...(subsPorConcepto.get(c.id) || [])].sort(porNombre);
    return { ...c, subconceptos: subs, completo: subs.length > 0 };
  };

  const arbol = [...generales].sort(porNombre).map((g) => {
    const cs = [...(conceptosPorGeneral.get(g.id) || [])].sort(porNombre).map(conRamas);
    const conceptosIncompletos = cs.filter((c) => !c.completo).length;
    return {
      ...g,
      conceptos: cs,
      completo: cs.length > 0 && conceptosIncompletos === 0,
      conceptosIncompletos,
      cuentas: cs.reduce((n, c) => n + c.subconceptos.length, 0),
    };
  });

  const huerfanos = {
    conceptos: conceptos.filter((c) => !idsGenerales.has(c.generalId)).sort(porNombre).map(conRamas),
    subconceptos: subconceptos.filter((s) => !idsConceptos.has(s.conceptId)).sort(porNombre),
  };

  return {
    generales: arbol,
    huerfanos,
    resumen: {
      cuentas: arbol.reduce((n, g) => n + g.cuentas, 0),
      generales: arbol.length,
      generalesIncompletos: arbol.filter((g) => !g.completo).length,
      conceptosIncompletos: arbol.reduce((n, g) => n + g.conceptosIncompletos, 0),
      huerfanos: huerfanos.conceptos.length + huerfanos.subconceptos.length,
    },
  };
}

/** Lo que le falta a un General, en palabras, o null si está completo. */
export function faltaEnGeneral(g) {
  if (!g.conceptos.length) return "Falta agregar un concepto";
  if (g.conceptosIncompletos === 1) return "1 concepto sin subconcepto";
  if (g.conceptosIncompletos > 1) return `${g.conceptosIncompletos} conceptos sin subconcepto`;
  return null;
}

/** Lo que le falta a un Concepto, o null si está completo. */
export const faltaEnConcepto = (c) => (c.subconceptos.length ? null : "Falta agregar un subconcepto");

const normalizar = (s) =>
  (s || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/**
 * Filtra el árbol sin romper sus ramas.
 * - tipo: "todos" | "entrada" | "salida" | "ambos" (el tipo es del General).
 * - texto: se busca en los tres niveles. Un elemento se queda si coincide él, un
 *   ancestro (se ven todos sus hijos) o un descendiente (se ve el camino hasta él).
 * - soloIncompletos: deja solo los Generales y Conceptos a los que les falta algo.
 */
export function filtrarArbol(generales, { tipo = "todos", texto = "", soloIncompletos = false } = {}) {
  const q = normalizar(texto);
  const coincide = (item) => !q || normalizar(item.name).includes(q);

  return generales
    .filter((g) => tipo === "todos" || g.type === tipo)
    .filter((g) => !soloIncompletos || !g.completo)
    .map((g) => {
      const conceptos = g.conceptos
        .filter((c) => !soloIncompletos || !c.completo)
        .map((c) => {
          if (coincide(g) || coincide(c)) return c;
          const subconceptos = c.subconceptos.filter(coincide);
          return subconceptos.length ? { ...c, subconceptos } : null;
        })
        .filter(Boolean);
      if (coincide(g)) return { ...g, conceptos };
      return conceptos.length ? { ...g, conceptos } : null;
    })
    .filter(Boolean);
}

/**
 * ¿Se puede eliminar? Devuelve el motivo si no se puede, o null.
 * Un General con conceptos o un Concepto con subconceptos no se borran desde aquí:
 * dejarían ramas sueltas (huérfanos) que ya no sirven en los movimientos. Los
 * services siguen validando lo suyo (transacciones asociadas, punto de venta).
 */
export function motivoNoEliminar(item, nivel) {
  if (item.locked) return "Pertenece a la integración con punto de venta: solo se le puede cambiar el nombre.";
  if (nivel === "general" && item.conceptos?.length) {
    const n = item.conceptos.length;
    return `Tiene ${n} ${n === 1 ? "concepto" : "conceptos"}. Elimínalos o muévelos a otro General primero.`;
  }
  if (nivel === "concepto" && item.subconceptos?.length) {
    const n = item.subconceptos.length;
    return `Tiene ${n} ${n === 1 ? "subconcepto" : "subconceptos"}. Elimínalos o muévelos a otro Concepto primero.`;
  }
  return null;
}
