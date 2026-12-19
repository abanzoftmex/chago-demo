import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../../context/AuthContextMultiTenant";
import { disenoNuevoActivo, vistaPreviaLocal } from "../diseno";

/**
 * ¿Este negocio ve el diseño nuevo? Lee `tenantInfo`, que ya trae el documento
 * del negocio completo: no hace ninguna lectura extra a Firestore.
 *
 * En desarrollo acepta `?diseno=nuevo|viejo|auto` para comparar (ver `lib/diseno.js`).
 */
export function useDisenoNuevo() {
  const { tenantInfo } = useAuth();
  const router = useRouter();
  const delNegocio = disenoNuevoActivo(tenantInfo);
  const [vistaPrevia, setVistaPrevia] = useState(null);

  useEffect(() => {
    if (!router.isReady) return;
    setVistaPrevia(
      vistaPreviaLocal({
        produccion: process.env.NODE_ENV === "production",
        query: router.query,
        almacen: typeof window !== "undefined" ? window.sessionStorage : null,
      })
    );
  }, [router.isReady, router.query]);

  return vistaPrevia ?? delNegocio;
}
