/**
 * POST /api/integrations/pos-transactions
 *
 * Recibe una venta ya cobrada en punto-de-venta y la refleja como Entrada.
 * Llamada de sistema (Authorization: Bearer <token del vínculo>), nunca de
 * un usuario logueado en el navegador — mismo criterio que ya usan
 * api/cron/*.js en este repo.
 *
 * Idempotente por `externalId` (el _id de la venta en punto-de-venta): si ya
 * se recibió antes, devuelve la misma transacción en vez de duplicarla —
 * necesario porque punto-de-venta reintenta envíos que no confirmaron a
 * tiempo.
 *
 * Pago dividido: si llega `payments` con más de un método, la venta se
 * registra como una transacción por método —cada una en su subconcepto— y
 * todas agrupadas (ver `createPosTransactionGroupWithPayments`). Sin
 * `payments`, o con uno solo, funciona como siempre.
 *
 * "El que manda es el que envía": la transacción nace con `locked:true` y
 * `origen:'pos_sync'`. La UI de chago-demo debe ocultar edición/eliminación
 * sobre eso, y `firestore.rules` (cambio a desplegar aparte) se lo niega a
 * un usuario normal — este endpoint, con credencial de Admin SDK, no está
 * sujeto a esas reglas.
 */

import admin, { assertAdminInitialized } from "../../../lib/firebase/firebaseAdmin";
import { verifyPosIntegrationToken, extractBearerToken, motivoDeOrigenRechazado } from "../../../lib/server/posIntegrationService";
import {
  createPosTransactionGroupWithPayments,
  findPosTransactionByExternalId,
  posTransactionBase,
  POS_KIND_SALE,
} from "../../../lib/server/posTransactionWriter";
import { missingSalesCatalog } from "../../../lib/server/posCatalog";
import { rutaAdjunto } from "../../../lib/adjuntos";
import crypto from "crypto";

export const config = {
  api: { bodyParser: { sizeLimit: "12mb" } }, // el PDF adjunto va en base64 en el body
};

const VALID_PAYMENT_METHODS = ["Efectivo", "Tarjeta Débito", "Tarjeta Crédito", "Transferencia"];

async function uploadAttachment(chagoTenantId, transactionId, base64, fileName) {
  const bucket = admin.storage().bucket();
  const buffer = Buffer.from(base64, "base64");
  // Un folio con "/" partiría la ruta en carpetas.
  const storedName = `${Date.now()}_${fileName.replaceAll("/", "-")}`;
  const path = rutaAdjunto(chagoTenantId, transactionId, storedName);
  const file = bucket.file(path);
  const downloadToken = crypto.randomUUID();

  await file.save(buffer, {
    metadata: {
      contentType: "application/pdf",
      metadata: { firebaseStorageDownloadTokens: downloadToken, originalFileName: fileName },
    },
  });

  const fileUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${downloadToken}`;

  return {
    fileName: storedName,
    fileUrl,
    fileType: "application/pdf",
    fileSize: buffer.length,
    uploadedAt: new Date().toISOString(),
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: `Método ${req.method} no permitido` });
  }

  if (!assertAdminInitialized(res)) return;

  const token = extractBearerToken(req);
  const {
    chagoTenantId,
    externalId,
    amount,
    paymentMethod,
    payments,
    folio,
    date,
    description,
    ticketPdfBase64,
    sistemaOrigen,
  } = req.body || {};

  if (!chagoTenantId) return res.status(400).json({ error: "chagoTenantId es requerido" });
  if (!externalId) return res.status(400).json({ error: "externalId es requerido" });
  if (!(parseFloat(amount) > 0)) return res.status(400).json({ error: "amount debe ser mayor a 0" });
  if (!VALID_PAYMENT_METHODS.includes(paymentMethod)) {
    return res.status(400).json({ error: `paymentMethod debe ser uno de: ${VALID_PAYMENT_METHODS.join(", ")}` });
  }

  const verification = await verifyPosIntegrationToken(chagoTenantId, token);
  if (!verification.ok) return res.status(401).json({ error: verification.error });

  const { integration } = verification;

  // Un solo sistema a la vez: un negocio que cambió de punto de venta no recibe del anterior
  // (ver `motivoDeOrigenRechazado`). 409 y no 400: el envío es válido, es el remitente el que ya no.
  const origenRechazado = motivoDeOrigenRechazado(integration, sistemaOrigen);
  if (origenRechazado) return res.status(409).json({ error: origenRechazado, codigo: "ORIGEN_NO_VIGENTE" });
  const amountNum = parseFloat(amount);

  /*
    Las partes de la venta: una por método de pago. Un punto de venta sin pago
    dividido —o uno viejo que no manda `payments`— produce una sola, con el
    método y el monto de siempre.

    Si llega el desglose tiene que cuadrar con el monto: una diferencia querría
    decir que en chago-demo entraría otro dinero del que se cobró.
  */
  const lineas = Array.isArray(payments)
    ? payments
      .map((p) => ({ method: String(p?.method || ""), amount: Math.round((parseFloat(p?.amount) || 0) * 100) / 100 }))
      .filter((p) => p.amount > 0)
    : [];
  const partes = lineas.length > 1 ? lineas : [{ method: paymentMethod, amount: amountNum }];

  const metodoInvalido = partes.find((p) => !VALID_PAYMENT_METHODS.includes(p.method));
  if (metodoInvalido) {
    return res.status(400).json({ error: `paymentMethod debe ser uno de: ${VALID_PAYMENT_METHODS.join(", ")}` });
  }
  if (partes.length > 1) {
    const suma = partes.reduce((s, p) => s + p.amount, 0);
    if (Math.abs(suma - amountNum) > 0.01) {
      return res.status(400).json({ error: `El desglose de pagos (${suma.toFixed(2)}) no cuadra con el monto (${amountNum.toFixed(2)})` });
    }
  }

  const sinSubconcepto = partes.find((p) => !integration.subconceptIds?.[p.method]);
  if (!integration.generalId || !integration.conceptId || sinSubconcepto) {
    return res.status(409).json({
      error: "Este tenant no tiene el catálogo de Ventas POS activado — vuelve a guardar el vínculo en Torre de Control",
    });
  }

  try {
    const db = admin.firestore();

    // Idempotencia: una venta ya recibida antes no se duplica. La colección la
    // comparten ventas y compras, así que un `externalId` repetido que
    // pertenezca al otro flujo es una colisión de identificadores, no un
    // reintento — devolver el id de una compra aquí perdería la venta.
    const existing = await findPosTransactionByExternalId(db, chagoTenantId, externalId);
    if (existing) {
      if ((existing.data().posKind || POS_KIND_SALE) !== POS_KIND_SALE) {
        return res.status(409).json({ error: "Ese externalId ya lo usa otro movimiento del punto de venta" });
      }
      // Si fue un pago dividido, lo que conoce punto-de-venta es la principal
      return res.status(200).json({
        chagoTransactionId: existing.data().posSplitGroup || existing.id,
        alreadyExisted: true,
      });
    }

    // Los ids de posIntegration pueden apuntar a documentos que ya no están
    // (limpieza o restauración del tenant). Aceptar la venta así la dejaría
    // colgando de un General inexistente y el POS la daría por enviada. Con un
    // 409 queda en espera y el cron la reintenta hasta que se vuelva a guardar
    // el vínculo en Torre de Control, que recrea el catálogo.
    const faltantes = await missingSalesCatalog(db, chagoTenantId, integration, partes.map((p) => p.method));
    if (faltantes.length > 0) {
      console.warn(`⚠️ Venta POS rechazada: faltan documentos del catálogo en ${chagoTenantId}:`, faltantes);
      return res.status(409).json({
        error: "El catálogo de Ventas POS de este tenant ya no existe (¿se limpió o restauró el tenant?) — vuelve a guardar el vínculo en Torre de Control",
      });
    }

    const base = description || `Venta POS · Folio ${folio || externalId}`;
    const transactionParts = partes.map((p) => ({
      ...posTransactionBase({
        amount: p.amount,
        externalId,
        date,
        posKind: POS_KIND_SALE,
        posSystem: integration.sistemaOrigen,
      }),
      type: "entrada",
      generalId: integration.generalId,
      conceptId: integration.conceptId,
      subconceptId: integration.subconceptIds[p.method],
      // En un pago dividido cada parte dice qué es, para que al verlas juntas
      // en la lista se entienda que son la misma venta
      description: partes.length > 1 ? `${base} · ${p.method} (pago dividido)` : base,
      externalFolio: folio || null,
    }));

    // Nacen junto con el pago que las salda: sin él, chago-demo las mostraba
    // "pagadas" con saldo pendiente y el reporte de pagos reales no las veía.
    const refs = await createPosTransactionGroupWithPayments(db, chagoTenantId, transactionParts);
    const docRef = refs[0];

    if (ticketPdfBase64) {
      try {
        const attachment = await uploadAttachment(chagoTenantId, docRef.id, ticketPdfBase64, `ticket_${folio || externalId}.pdf`);
        await docRef.update({ attachments: [attachment] });
      } catch (attachError) {
        // El adjunto es un plus, no debe tumbar la creación de la entrada ya
        // guardada — se registra y se sigue.
        console.error("⚠️ Error subiendo adjunto de venta POS (entrada ya creada):", attachError);
      }
    }

    return res.status(201).json({
      chagoTransactionId: docRef.id,
      ...(refs.length > 1 && { chagoTransactionIds: refs.map((r) => r.id) }),
    });
  } catch (error) {
    console.error("❌ Error creando entrada desde POS:", error);
    return res.status(500).json({ error: "Error interno del servidor", message: error.message });
  }
}
