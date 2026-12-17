import { Resend } from "resend";
import { assertAdminInitialized } from "../../../lib/firebase/firebaseAdmin";
import { requireTenantMember } from "../../../lib/server/requireTenantMember";

// Los avisos salen al capturar una salida o un pago: los mismos roles que pueden
// escribir esos datos (canManageDataInTenant en firestore.rules).
const ROLES_QUE_ENVIAN = ["admin", "contador"];

// We expect NEXT_PUBLIC_RESEND_API_KEY or RESEND_API_KEY set in the environment
const apiKey =
  process.env.RESEND_API_KEY || process.env.NEXT_PUBLIC_RESEND_API_KEY;
const resend = apiKey ? new Resend(apiKey) : null;

// Rate limiting para Resend (2 emails por segundo)
let lastEmailTime = 0;
const EMAIL_RATE_LIMIT = 500; // 500ms entre emails (2 por segundo)

async function rateLimit() {
  const now = Date.now();
  const timeSinceLastEmail = now - lastEmailTime;
  
  if (timeSinceLastEmail < EMAIL_RATE_LIMIT) {
    const delay = EMAIL_RATE_LIMIT - timeSinceLastEmail;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  
  lastEmailTime = Date.now();
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!assertAdminInitialized(res)) return;

  const { to, subject, html, tenantId } = req.body || {};

  try {
    // Sin esto, cualquiera que conociera la ruta podía mandar correos con el
    // contenido que quisiera desde nuestro dominio.
    const acceso = await requireTenantMember(req, tenantId);
    if (!acceso.ok) {
      return res.status(acceso.status).json({ error: acceso.error });
    }
    if (!ROLES_QUE_ENVIAN.includes(acceso.role)) {
      return res.status(403).json({ error: "Tu rol no puede enviar correos" });
    }

    if (!to || typeof to !== "string" || !subject || !html) {
      return res.status(400).json({ error: "Parámetros inválidos" });
    }

    if (!resend) {
      return res
        .status(500)
        .json({ error: "Falta configurar la API Key de Resend" });
    }

    // Aplicar rate limiting antes de enviar
    await rateLimit();
    
    const from = "Chago Notificaciones <noreply@email.jhernandez.mx>";
    const result = await resend.emails.send({ from, to, subject, html });
    // Resend no lanza cuando rechaza un envío: lo devuelve en `error`
    if (result?.error) {
      console.error("Resend rechazó el correo:", result.error);
      return res.status(502).json({ error: "El proveedor de correo rechazó el envío" });
    }
    return res.status(200).json({ success: true, id: result?.data?.id || null });
  } catch (error) {
    console.error("Error sending email:", error);
    return res.status(500).json({ error: "Error al enviar el correo" });
  }
}
