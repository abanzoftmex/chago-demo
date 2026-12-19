/**
 * Borra de Storage los archivos adjuntos de una transacción o de un pago.
 * POST { tenantId, tipo: "transaccion" | "pago", id, fileNames: [...] }
 *
 * No modifica el documento: eso lo hace después el navegador, con las reglas de
 * Firestore. Aquí solo se borran archivos que el documento tiene registrados, y
 * las rutas se arman con sus datos, nunca con una que mande quien llama.
 */

import admin, { assertAdminInitialized } from "../../../lib/firebase/firebaseAdmin";
import { requireTenantMember } from "../../../lib/server/requireTenantMember";
import { rutasPosibles } from "../../../lib/adjuntos";

// Los mismos roles que en firestore.rules: quitar un adjunto es EDITAR la
// transacción; los archivos de un pago se van al ELIMINAR el pago.
const TIPOS = {
  transaccion: { coleccion: "transacciones", roles: ["admin", "contador"], transactionId: (doc) => doc.id },
  pago: { coleccion: "payments", roles: ["admin"], transactionId: (doc) => doc.data().transactionId },
};

const esId = (valor) => typeof valor === "string" && valor !== "" && !valor.includes("/");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  if (!assertAdminInitialized(res)) return;

  const { tenantId, tipo, id, fileNames } = req.body || {};

  try {
    if (!esId(tenantId)) return res.status(400).json({ error: "tenantId es requerido" });

    const acceso = await requireTenantMember(req, tenantId);
    if (!acceso.ok) return res.status(acceso.status).json({ error: acceso.error });

    const config = Object.hasOwn(TIPOS, tipo) ? TIPOS[tipo] : null;
    if (!config || !esId(id) || !Array.isArray(fileNames) || fileNames.length === 0) {
      return res.status(400).json({ error: "Parámetros inválidos" });
    }
    if (!config.roles.includes(acceso.role)) {
      return res.status(403).json({ error: "Tu rol no puede eliminar este archivo" });
    }

    const doc = await admin.firestore().collection(`tenants/${tenantId}/${config.coleccion}`).doc(id).get();
    if (!doc.exists) return res.status(404).json({ error: "El registro no existe" });
    if (doc.data().locked === true) {
      return res.status(403).json({ error: "Lo registró el punto de venta: sus archivos no se eliminan desde aquí" });
    }

    const registrados = new Set((doc.data().attachments || []).map((a) => a?.fileName));
    if (!fileNames.every((nombre) => esId(nombre) && registrados.has(nombre))) {
      return res.status(404).json({ error: "El archivo no pertenece a este registro" });
    }

    const bucket = admin.storage().bucket();
    const rutas = fileNames.flatMap((nombre) => rutasPosibles(tenantId, config.transactionId(doc), nombre));
    await Promise.all(rutas.map((ruta) => bucket.file(ruta).delete({ ignoreNotFound: true })));

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error eliminando adjuntos:", error);
    return res.status(500).json({ error: "Error al eliminar el archivo" });
  }
}
