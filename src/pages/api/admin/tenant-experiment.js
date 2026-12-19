/**
 * Enciende o apaga una función en prueba de un negocio (superadmin).
 * PUT { tenantId, experimento, activo }
 *
 * Solo acepta las claves de `EXPERIMENTOS` (lib/diseno.js) y booleanos reales.
 * Escribe únicamente `experimentos.<clave>` en `tenants/{tenantId}`: no toca
 * ningún otro campo ni dato del negocio. Como en pos-deluxe, no deja rastro en la
 * bitácora del negocio: es una decisión de la plataforma, no del negocio.
 */

import admin, { assertAdminInitialized } from "../../../lib/firebase/firebaseAdmin";
import { verifySetupSessionCookie } from "../../../lib/server/setupSession";
import { esExperimento, experimentosDe } from "../../../lib/diseno";

export default async function handler(req, res) {
  if (req.method !== "PUT") {
    return res.status(405).json({ message: "Método no permitido" });
  }

  if (!assertAdminInitialized(res)) return;

  const setupPassword = process.env.TENANT_SETUP_PASSWORD;
  if (!setupPassword || !verifySetupSessionCookie(req.headers.cookie, setupPassword)) {
    return res.status(401).json({ message: "Sesión de configuración expirada o inválida" });
  }

  const { tenantId, experimento, activo } = req.body || {};

  if (!tenantId || typeof tenantId !== "string") {
    return res.status(400).json({ message: "El tenant es requerido" });
  }
  if (!esExperimento(experimento) || typeof activo !== "boolean") {
    return res.status(400).json({ message: "Valor inválido" });
  }

  try {
    const tenantRef = admin.firestore().collection("tenants").doc(tenantId);
    const snap = await tenantRef.get();
    if (!snap.exists) {
      return res.status(404).json({ message: "Tenant no encontrado" });
    }

    // `update` con ruta con punto: solo esa hoja del mapa, nada más.
    await tenantRef.update({ [`experimentos.${experimento}`]: activo });

    const despues = await tenantRef.get();
    return res.status(200).json({ experimentos: experimentosDe(despues.data()) });
  } catch (error) {
    console.error("❌ Error en tenant-experiment:", error);
    return res.status(500).json({ message: "Error interno del servidor" });
  }
}
