/**
 * PDF del reporte (Reportes › Exportar PDF): diseño ejecutivo, claro y ligero.
 *
 * Un solo diseño para todos los negocios. Solo dibuja: no lee Firestore (los
 * catálogos y el logo llegan ya resueltos desde services/pdfTemplates.js), así se
 * puede generar también fuera del navegador para revisarlo.
 *
 * Colores: los base del sistema (globals.css) para lo que tiene tipo —
 * entrada = emerald, salida = rose, genérico = slate— y todo lo demás en beige
 * claro y tinta cálida, como el diseño nuevo, para que no pese a la vista.
 */

import { autoTable } from "jspdf-autotable";
import { addLogoToPDF } from "../utils/logoUtils";

export const COLORES = {
  tinta: [30, 41, 59], // slate-800: títulos y cifras sin tipo
  texto: [68, 64, 60], // stone-700
  suave: [120, 113, 108], // stone-500: etiquetas y notas
  borde: [231, 227, 218], // beige (bordes del diseño nuevo)
  beige: [243, 240, 232], // encabezados de tabla
  beigeClaro: [251, 250, 247], // tarjetas y renglones alternos
  blanco: [255, 255, 255],
  entrada: [4, 120, 87], // emerald-700
  salida: [190, 18, 60], // rose-700
  aviso: [180, 83, 9], // amber-700: parcial
};

const PAGINA = { ancho: 210, alto: 297, margen: 15 };
const ANCHO_UTIL = PAGINA.ancho - PAGINA.margen * 2;
const INICIO_CONTENIDO = 34; // debajo de la cabecera
const LIMITE_CONTENIDO = 275; // arriba del pie
const MAX_MOVIMIENTOS = 100;

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const CERO = "$0.00";

/** «$1,234.50» y, si es negativo, «-$1,234.50» (no «$-1,234.50»). */
export const formatoMonto = (monto) => {
  const n = Number(monto || 0);
  const texto = Math.abs(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}$${texto}`;
};

const colorDeSaldo = (valor) => (valor >= 0 ? COLORES.entrada : COLORES.salida);

/** Fecha local a partir de Date, Timestamp de Firestore o "YYYY-MM-DD". */
export function fechaLocal(valor) {
  if (!valor) return null;
  if (valor?.toDate) return valor.toDate();
  if (valor instanceof Date) return valor;
  if (typeof valor === "string") {
    const [y, m, d] = valor.split("T")[0].split("-").map(Number);
    if (y && m && d) return new Date(y, m - 1, d);
  }
  const f = new Date(valor);
  return isNaN(f.getTime()) ? null : f;
}

const fechaLarga = (f) => `${f.getDate()} ${MESES[f.getMonth()]} ${f.getFullYear()}`;
const fechaCorta = (f) => f.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

export function textoPeriodo(filters = {}) {
  const ini = fechaLocal(filters.startDate);
  const fin = fechaLocal(filters.endDate);
  if (!ini || !fin) return "Todas las fechas";
  return `${fechaLarga(ini)} – ${fechaLarga(fin)}`;
}

/* ───────────── piezas ───────────── */

async function cabecera(doc, { titulo, nombreNegocio, logoUrl, ahora }) {
  const { margen, ancho } = PAGINA;
  try {
    await addLogoToPDF(doc, margen, 10, 12, logoUrl, 38, { fondo: COLORES.beige, texto: COLORES.tinta });
  } catch (e) {
    console.error("Error añadiendo logo:", e);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLORES.tinta);
  doc.text(titulo, ancho - margen, 15.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLORES.suave);
  const generado = `Generado el ${fechaCorta(ahora)} a las ${ahora.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`;
  doc.text(nombreNegocio ? `${nombreNegocio} · ${generado}` : generado, ancho - margen, 21, { align: "right" });

  doc.setDrawColor(...COLORES.borde);
  doc.setLineWidth(0.3);
  doc.line(margen, 27, ancho - margen, 27);
}

function titulo(doc, texto, y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLORES.tinta);
  doc.text(texto, PAGINA.margen, y + 3);
  return y + 7;
}

/** Tarjeta: fondo beige claro, acento de color a la izquierda, cifra en el color de su tipo. */
function tarjeta(doc, x, y, ancho, { etiqueta, valor, color = COLORES.tinta, nota = "" }) {
  const alto = 21;
  doc.setFillColor(...COLORES.beigeClaro);
  doc.setDrawColor(...COLORES.borde);
  doc.setLineWidth(0.2);
  doc.roundedRect(x, y, ancho, alto, 1.8, 1.8, "FD");
  doc.setFillColor(...color);
  doc.rect(x, y + 3.5, 0.9, alto - 7, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORES.suave);
  doc.text(String(etiqueta), x + 4, y + 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...color);
  doc.text(String(valor), x + 4, y + 12.8);

  if (nota) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...COLORES.suave);
    doc.text(String(nota), x + 4, y + 17.6);
  }
  return alto;
}

/**
 * Una fila de tarjetas que reparte el ancho útil en `columnas` (por defecto, una
 * por tarjeta). Devuelve la y siguiente.
 */
function filaTarjetas(doc, y, tarjetas, columnas = tarjetas.length) {
  if (!tarjetas.length) return y;
  const espacio = 3;
  const ancho = (ANCHO_UTIL - espacio * (columnas - 1)) / columnas;
  let alto = 0;
  tarjetas.forEach((t, i) => {
    alto = tarjeta(doc, PAGINA.margen + i * (ancho + espacio), y, ancho, t);
  });
  return y + alto + 7;
}

/**
 * Estilo común de las tablas: encabezado beige, solo líneas horizontales, letra
 * chica. El encabezado se alinea como su columna y los «$0.00» van en gris, para
 * que no compitan con las cifras que sí cuentan.
 */
function tabla(doc, { y, head, body, columnStyles, didParseCell, ...resto }) {
  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    theme: "plain",
    margin: { left: PAGINA.margen, right: PAGINA.margen, top: INICIO_CONTENIDO },
    styles: {
      font: "helvetica",
      fontSize: 8,
      textColor: COLORES.texto,
      cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 },
      lineColor: COLORES.borde,
      lineWidth: { bottom: 0.15 },
      valign: "middle",
    },
    headStyles: {
      fillColor: COLORES.beige,
      textColor: COLORES.tinta,
      fontStyle: "bold",
      fontSize: 7.5,
      lineWidth: 0,
    },
    alternateRowStyles: { fillColor: COLORES.beigeClaro },
    columnStyles,
    didParseCell: (c) => {
      if (c.section === "head") c.cell.styles.halign = columnStyles?.[c.column.index]?.halign || "left";
      if (c.section === "body" && c.cell.raw === CERO) {
        c.cell.styles.textColor = COLORES.suave;
        c.cell.styles.fontStyle = "normal";
      }
      didParseCell?.(c);
    },
    ...resto,
  });
  return doc.lastAutoTable.finalY + 8;
}

/** ¿Cabe un bloque de `alto` mm? Si no, página nueva (con su cabecera). */
async function asegurarEspacio(doc, y, alto, cab) {
  if (y + alto <= LIMITE_CONTENIDO) return y;
  doc.addPage();
  await cabecera(doc, cab);
  return INICIO_CONTENIDO;
}

function pie(doc, ahora) {
  const total = doc.getNumberOfPages();
  const { margen, ancho } = PAGINA;
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...COLORES.borde);
    doc.setLineWidth(0.3);
    doc.line(margen, 284, ancho - margen, 284);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...COLORES.suave);
    doc.text("Sistema de Entradas y Salidas · Abanzoft", margen, 289);
    doc.text(`Página ${i} de ${total}`, ancho - margen, 289, { align: "right" });
    if (i === total) {
      doc.text(`Documento generado automáticamente el ${ahora.toLocaleString("es-MX")}`, ancho / 2, 293, { align: "center" });
    }
  }
}

/* ───────────── reporte ───────────── */

const ETIQUETAS_ESTADO = {
  salida: { pagado: "Pagadas", parcial: "Parciales", pendiente: "Pendientes" },
  entrada: { pagado: "Cubiertas", parcial: "Parciales", pendiente: "Pendientes" },
};
const COLOR_ESTADO = { pagado: COLORES.entrada, parcial: COLORES.aviso, pendiente: COLORES.salida };

function tarjetasDeEstado(estados, tipo) {
  return Object.entries(estados || {})
    .filter(([estado, d]) => estado !== "pendienteAnterior" && d?.count > 0 && ETIQUETAS_ESTADO[tipo][estado])
    .map(([estado, d]) => ({
      etiqueta: ETIQUETAS_ESTADO[tipo][estado],
      valor: String(d.count),
      color: COLOR_ESTADO[estado],
      nota: formatoMonto((d.amount || 0) + (d.balance || 0)),
    }));
}

function enRango(fecha, filters) {
  const ini = fechaLocal(filters.startDate);
  const fin = fechaLocal(filters.endDate);
  if (!ini || !fin || !fecha) return true;
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  return d >= new Date(ini.getFullYear(), ini.getMonth(), ini.getDate()) && d <= new Date(fin.getFullYear(), fin.getMonth(), fin.getDate());
}

/**
 * Dibuja el reporte completo en `doc` (jsPDF A4 vertical, mm).
 * @param {object} p
 * @param {object[]} p.transactions
 * @param {object} p.stats       generateReportStats
 * @param {object} p.filters
 * @param {{ concepts, providers, generals, subconcepts }} p.catalogos  para nombrar los movimientos
 * @param {string|null} p.logoUrl
 * @param {string} [p.nombreNegocio]
 * @param {Date} [p.ahora]
 */
export async function dibujarReporte(doc, { transactions = [], stats, filters = {}, catalogos = {}, logoUrl = null, nombreNegocio = "", ahora = new Date() }) {
  const cab = { titulo: "Reporte administrativo", nombreNegocio, logoUrl, ahora };
  await cabecera(doc, cab);

  // Periodo, en una franja beige
  let y = INICIO_CONTENIDO;
  doc.setFillColor(...COLORES.beigeClaro);
  doc.setDrawColor(...COLORES.borde);
  doc.setLineWidth(0.2);
  doc.roundedRect(PAGINA.margen, y, ANCHO_UTIL, 11, 1.8, 1.8, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...COLORES.suave);
  doc.text("PERIODO", PAGINA.margen + 4, y + 6.8);
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORES.tinta);
  doc.text(textoPeriodo(filters), PAGINA.margen + 20, y + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLORES.suave);
  const total = stats.totalTransactions ?? (stats.entradasCount || 0) + (stats.salidasCount || 0);
  doc.text(`${total} ${total === 1 ? "transacción" : "transacciones"}`, PAGINA.margen + ANCHO_UTIL - 4, y + 7, { align: "right" });
  y += 18;

  // Resumen ejecutivo
  const balanceMes = (stats.totalEntradas || 0) - (stats.totalSalidas || 0);
  y = titulo(doc, "Resumen ejecutivo", y);
  y = filaTarjetas(doc, y, [
    { etiqueta: "Arrastre de entradas", valor: formatoMonto(stats.carryoverIncome), color: COLORES.entrada, nota: "Del mes anterior" },
    { etiqueta: "Total entradas", valor: formatoMonto(stats.totalEntradas), color: COLORES.entrada, nota: `${stats.entradasCount || 0} entradas` },
    { etiqueta: "Total salidas", valor: formatoMonto(stats.totalSalidas), color: COLORES.salida, nota: `${stats.salidasCount || 0} salidas` },
    {
      etiqueta: "Balance total",
      valor: formatoMonto(stats.totalBalance),
      color: colorDeSaldo(stats.totalBalance || 0),
      nota: (stats.totalBalance || 0) >= 0 ? "A favor" : "En contra",
    },
  ]);

  y = titulo(doc, "Desglose del mes", y);
  y = filaTarjetas(doc, y, [
    { etiqueta: "Entradas del mes", valor: formatoMonto(stats.totalEntradas), color: COLORES.entrada, nota: `${stats.entradasCount || 0} transacciones` },
    { etiqueta: "Salidas del mes", valor: formatoMonto(stats.totalSalidas), color: COLORES.salida, nota: `${stats.salidasCount || 0} transacciones` },
    { etiqueta: "Balance del mes", valor: formatoMonto(balanceMes), color: colorDeSaldo(balanceMes), nota: "Solo este periodo" },
  ]);

  // Estado de pagos
  for (const [tipo, estados, cuenta, nombre] of [
    ["salida", stats.paymentStatusSalidas, stats.salidasCount, "Estado de salidas"],
    ["entrada", stats.paymentStatusEntradas, stats.entradasCount, "Estado de entradas"],
  ]) {
    const tarjetas = cuenta > 0 ? tarjetasDeEstado(estados, tipo) : [];
    if (!tarjetas.length) continue;
    y = await asegurarEspacio(doc, y, 35, cab);
    y = titulo(doc, nombre, y);
    y = filaTarjetas(doc, y, tarjetas, 3);
  }

  const columnasMontos = {
    0: { fontStyle: "bold", textColor: COLORES.tinta, cellWidth: 68 },
    1: { halign: "right", textColor: COLORES.entrada },
    2: { halign: "right", textColor: COLORES.salida },
    3: { halign: "right", fontStyle: "bold", textColor: COLORES.tinta },
    4: { halign: "center", cellWidth: 22 },
  };

  // Desgloses
  const desgloses = [
    {
      titulo: "Desglose por General",
      datos: stats.generalBreakdown,
      head: ["General", "Entradas", "Salidas", "Balance", "Mov."],
      orden: (a, b) => b.salidas + b.entradas - (a.salidas + a.entradas),
      fila: (nombre, d) => [nombre, formatoMonto(d.entradas), formatoMonto(d.salidas), formatoMonto(d.entradas - d.salidas), String(d.count)],
      // El balance de cada General, verde o rosa según su signo
      colorBalance: (d) => colorDeSaldo(d.entradas - d.salidas),
    },
    {
      titulo: "Desglose por Concepto",
      datos: stats.conceptBreakdown,
      head: ["Concepto", "Entradas", "Salidas", "Total", "Mov."],
      orden: (a, b) => b.total - a.total,
      fila: (nombre, d) => [nombre, formatoMonto(d.entradas), formatoMonto(d.salidas), formatoMonto(d.total), String(d.count)],
    },
    {
      titulo: "Desglose por Subconcepto",
      datos: stats.subconceptBreakdown,
      head: ["Subconcepto", "Entradas", "Salidas", "Total", "Mov."],
      orden: (a, b) => b.total - a.total,
      fila: (nombre, d) => [nombre, formatoMonto(d.entradas), formatoMonto(d.salidas), formatoMonto(d.total), String(d.count)],
    },
  ];

  for (const d of desgloses) {
    const filas = Object.entries(d.datos || {}).sort(([, a], [, b]) => d.orden(a, b));
    if (!filas.length) continue;
    y = await asegurarEspacio(doc, y, 30, cab);
    y = titulo(doc, d.titulo, y);
    y = tabla(doc, {
      y,
      head: d.head,
      body: filas.map(([nombre, datos]) => d.fila(nombre, datos)),
      columnStyles: columnasMontos,
      didParseCell: d.colorBalance
        ? (c) => {
            if (c.section === "body" && c.column.index === 3 && c.cell.raw !== CERO) c.cell.styles.textColor = d.colorBalance(filas[c.row.index][1]);
          }
        : undefined,
    });
  }

  // Proveedores
  const proveedores = Object.entries(stats.providerBreakdown || {}).sort(([, a], [, b]) => b.amount - a.amount);
  if (proveedores.length) {
    y = await asegurarEspacio(doc, y, 30, cab);
    y = titulo(doc, "Desglose por Proveedor", y);
    y = tabla(doc, {
      y,
      head: ["Proveedor", "Monto total", "Saldo pendiente", "Mov."],
      body: proveedores.map(([nombre, d]) => [nombre, formatoMonto(d.amount), formatoMonto(d.pendingAmount), String(d.count)]),
      columnStyles: {
        0: { fontStyle: "bold", textColor: COLORES.tinta, cellWidth: 82 },
        1: { halign: "right", textColor: COLORES.tinta },
        2: { halign: "right", textColor: COLORES.aviso },
        3: { halign: "center", cellWidth: 22 },
      },
    });
  }

  // Top 5 de salidas por General
  const topSalidas = Object.entries(stats.generalBreakdown || {})
    .filter(([, d]) => d.salidas > 0)
    .sort(([, a], [, b]) => b.salidas - a.salidas)
    .slice(0, 5);
  if (topSalidas.length) {
    y = await asegurarEspacio(doc, y, 18 + topSalidas.length * 9, cab);
    y = titulo(doc, "Top 5 · Salidas por General", y);
    const mayor = topSalidas[0][1].salidas || 1;
    for (const [nombre, d] of topSalidas) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...COLORES.tinta);
      doc.text(nombre && nombre.trim() ? nombre : "Sin General", PAGINA.margen, y + 3);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...COLORES.suave);
      doc.text(`${d.count || 0} mov.`, PAGINA.margen + 120, y + 3, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...COLORES.salida);
      doc.text(formatoMonto(d.salidas), PAGINA.margen + ANCHO_UTIL, y + 3, { align: "right" });
      // barra proporcional
      doc.setFillColor(...COLORES.beige);
      doc.roundedRect(PAGINA.margen, y + 4.6, ANCHO_UTIL, 1.6, 0.8, 0.8, "F");
      doc.setFillColor(...COLORES.salida);
      doc.roundedRect(PAGINA.margen, y + 4.6, Math.max(1.6, (ANCHO_UTIL * d.salidas) / mayor), 1.6, 0.8, 0.8, "F");
      y += 9;
    }
    y += 4;
  }

  // Detalle de movimientos (en página propia)
  if (transactions.length) {
    const nombres = (lista = []) => Object.fromEntries(lista.map((x) => [x.id, x.name]));
    const conceptos = nombres(catalogos.concepts);
    const proveedoresPorId = nombres(catalogos.providers);
    const generales = nombres(catalogos.generals);
    const subconceptos = nombres(catalogos.subconcepts);

    const enPeriodo = transactions.filter((t) => enRango(fechaLocal(t.date), filters));
    const filas = enPeriodo.slice(0, MAX_MOVIMIENTOS).map((t) => {
      const fecha = fechaLocal(t.date) || new Date();
      const ruta = [generales[t.generalId], conceptos[t.conceptId]].filter(Boolean).join(" / ");
      return {
        tipo: t.type,
        estado: t.status,
        celdas: [
          fechaCorta(fecha),
          t.type === "entrada" ? "Entrada" : "Salida",
          `${subconceptos[t.subconceptId] || "Sin subconcepto"}${ruta ? `\n${ruta}` : ""}`,
          proveedoresPorId[t.providerId] || "—",
          formatoMonto(t.amount),
          t.status === "pagado" ? "Pagado" : t.status === "parcial" ? "Parcial" : "Pendiente",
        ],
      };
    });

    doc.addPage();
    await cabecera(doc, { ...cab, titulo: "Detalle de transacciones" });
    y = titulo(doc, "Listado de transacciones", INICIO_CONTENIDO);
    y = tabla(doc, {
      y,
      head: ["Fecha", "Tipo", "Concepto", "Proveedor", "Monto", "Estado"],
      body: filas.map((f) => f.celdas),
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 18, fontStyle: "bold" },
        2: { cellWidth: 62 },
        3: { cellWidth: 36 },
        4: { halign: "right", cellWidth: 24, fontStyle: "bold", textColor: COLORES.tinta },
        5: { halign: "center", cellWidth: 18 },
      },
      didParseCell: (c) => {
        if (c.section !== "body") return;
        const f = filas[c.row.index];
        if (c.column.index === 1) c.cell.styles.textColor = f.tipo === "entrada" ? COLORES.entrada : COLORES.salida;
        if (c.column.index === 5) c.cell.styles.textColor = COLOR_ESTADO[f.estado] || COLOR_ESTADO.pendiente;
        // Concepto: se pinta a mano en didDrawCell (subconcepto en negritas y su ruta debajo)
        if (c.column.index === 2) c.cell.text = [""];
      },
      didDrawCell: (c) => {
        if (c.section !== "body" || c.column.index !== 2) return;
        const [principal, ruta] = c.cell.raw.split("\n");
        const x = c.cell.x + 2.5;
        const centro = c.cell.y + c.cell.height / 2;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(...COLORES.tinta);
        doc.text(doc.splitTextToSize(principal, c.cell.width - 5)[0], x, ruta ? centro - 0.6 : centro + 1);
        if (ruta) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.8);
          doc.setTextColor(...COLORES.suave);
          doc.text(doc.splitTextToSize(ruta, c.cell.width - 5)[0], x, centro + 3);
        }
      },
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        textColor: COLORES.texto,
        cellPadding: { top: 2.6, bottom: 2.6, left: 2.5, right: 2.5 },
        lineColor: COLORES.borde,
        lineWidth: { bottom: 0.15 },
        valign: "middle",
        minCellHeight: 10,
      },
    });

    if (enPeriodo.length > MAX_MOVIMIENTOS) {
      y = await asegurarEspacio(doc, y, 14, cab);
      doc.setFillColor(...COLORES.beigeClaro);
      doc.setDrawColor(...COLORES.borde);
      doc.roundedRect(PAGINA.margen, y - 3, ANCHO_UTIL, 10, 1.8, 1.8, "FD");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...COLORES.suave);
      doc.text(`Se muestran las primeras ${MAX_MOVIMIENTOS} de ${enPeriodo.length} transacciones del periodo.`, PAGINA.ancho / 2, y + 3, { align: "center" });
    }
  }

  pie(doc, ahora);
  return doc;
}
