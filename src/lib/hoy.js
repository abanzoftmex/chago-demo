/**
 * Cuentas del dashboard «Hoy» (diseño nuevo). Puras: reciben las transacciones
 * que el dashboard YA cargó (sin anuladas, ver transactionService) y no leen nada
 * de Firestore. Así se prueban sin emulador y no agregan ninguna consulta.
 */

export const toFecha = (valor) => {
  if (!valor) return null;
  const d = valor?.toDate ? valor.toDate() : valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(d?.getTime?.()) ? null : d;
};

const inicioDelDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Fin del domingo de esta semana (semana de lunes a domingo). */
export const finDeSemana = (hoy) => {
  const dia = hoy.getDay(); // 0 = domingo
  const faltan = dia === 0 ? 0 : 7 - dia;
  return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + faltan, 23, 59, 59, 999);
};

/** Lo que falta por pagar de una transacción; 0 si ya está saldada. */
export const restante = (t) => {
  if (t.status === "pagado") return 0;
  const monto = Number(t.amount) || 0;
  const saldo = t.balance !== undefined && t.balance !== null ? Number(t.balance) : monto - (Number(t.totalPaid) || 0);
  return Math.max(0, Number.isFinite(saldo) ? saldo : 0);
};

/** Cómo nombrar un movimiento: proveedor, subconcepto, concepto o descripción. */
export function nombrar(t, catalogos = {}) {
  const buscar = (lista, id) => (id ? (lista || []).find((x) => x.id === id)?.name : null);
  const proveedor = buscar(catalogos.providers, t.providerId);
  const subconcepto = buscar(catalogos.subconcepts, t.subconceptId);
  const concepto = buscar(catalogos.concepts, t.conceptId);
  const general = buscar(catalogos.generals, t.generalId);
  return {
    nombre: proveedor || subconcepto || concepto || t.description || (t.type === "entrada" ? "Entrada" : "Salida"),
    detalle: [general, concepto !== (proveedor || subconcepto || concepto) ? concepto : null].filter(Boolean).join(" · "),
  };
}

/**
 * Salidas con saldo pendiente, de la más vieja a la más nueva.
 * `cuando`: «vencido» (fecha anterior a hoy), «hoy», «semana» (hasta el domingo) o «despues».
 */
export function porPagar(transacciones, hoy, { tipo = "salida" } = {}) {
  const hoyInicio = inicioDelDia(hoy);
  const hoyFin = new Date(hoyInicio.getTime() + 86400000 - 1);
  const domingo = finDeSemana(hoy);

  const items = (transacciones || [])
    .filter((t) => t.type === tipo && restante(t) > 0)
    .map((t) => {
      const fecha = toFecha(t.date);
      let cuando = "despues";
      if (fecha && fecha < hoyInicio) cuando = "vencido";
      else if (fecha && fecha <= hoyFin) cuando = "hoy";
      else if (fecha && fecha <= domingo) cuando = "semana";
      return { t, fecha, monto: restante(t), cuando };
    })
    .sort((a, b) => (a.fecha?.getTime() ?? Infinity) - (b.fecha?.getTime() ?? Infinity));

  const cuenta = (c) => items.filter((i) => i.cuando === c).length;
  return {
    items,
    total: items.reduce((s, i) => s + i.monto, 0),
    vencidos: cuenta("vencido"),
    hoy: cuenta("hoy"),
    semana: cuenta("semana"),
  };
}

/** La frase del saludo, a partir de lo que hay por pagar. */
export function fraseDelDia({ vencidos, hoy, semana }) {
  const pagos = (n) => (n === 1 ? "1 pago" : `${n} pagos`);
  if (vencidos > 0) return `Tienes ${pagos(vencidos)} ${vencidos === 1 ? "vencido" : "vencidos"}.`;
  if (hoy > 0) return `Hoy ${hoy === 1 ? "vence" : "vencen"} ${pagos(hoy)}.`;
  if (semana > 0) return `Esta semana ${semana === 1 ? "vence" : "vencen"} ${pagos(semana)}.`;
  return "No tienes pagos por vencer esta semana.";
}

/** Lo último registrado (por fecha de captura, no por fecha del movimiento). */
export function ultimosRegistros(transacciones, n = 5) {
  return [...(transacciones || [])]
    .map((t) => ({ t, creado: toFecha(t.createdAt) || toFecha(t.date) }))
    .filter((x) => x.creado)
    .sort((a, b) => b.creado - a.creado)
    .slice(0, n);
}

/** Salidas del periodo agrupadas por General, de mayor a menor. */
export function dondeSeVaMas(transaccionesDelPeriodo, generals, n = 3) {
  const porGeneral = new Map();
  let total = 0;
  for (const t of transaccionesDelPeriodo || []) {
    if (t.type !== "salida") continue;
    const monto = Number(t.amount) || 0;
    total += monto;
    const id = t.generalId || "sin-general";
    porGeneral.set(id, (porGeneral.get(id) || 0) + monto);
  }
  const lista = [...porGeneral.entries()]
    .map(([id, monto]) => ({
      id,
      nombre: (generals || []).find((g) => g.id === id)?.name || "Sin general",
      monto,
      porcentaje: total > 0 ? Math.round((monto / total) * 100) : 0,
    }))
    .sort((a, b) => b.monto - a.monto);
  const mayor = lista[0]?.monto || 0;
  return {
    total,
    items: lista.slice(0, n).map((x) => ({ ...x, ancho: mayor > 0 ? (x.monto / mayor) * 100 : 0 })),
  };
}

/** «Hoy, 9:12» · «Ayer» · «lunes» · «3 dic». */
export function cuandoFue(fecha, hoy) {
  const dias = Math.round((inicioDelDia(hoy) - inicioDelDia(fecha)) / 86400000);
  if (dias === 0) return `Hoy, ${fecha.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" })}`;
  if (dias === 1) return "Ayer";
  if (dias > 1 && dias < 7) return fecha.toLocaleDateString("es-MX", { weekday: "long" });
  return fecha.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

/** Qué parte de lo que entró ya salió (0–100+), o null si no entró nada. */
export const porcentajeGastado = (entradas, salidas) => (entradas > 0 ? Math.round((salidas / entradas) * 100) : null);

/** Nombre para el saludo: primer nombre, o la parte local del correo. */
export const nombreParaSaludo = (user) =>
  (user?.displayName || "").trim().split(/\s+/)[0] || (user?.email || "").split("@")[0] || "";
