/**
 * Funciones en prueba por negocio («experimentos»).
 *
 * Viven en `tenants/{tenantId}.experimentos` y SOLO las cambia el superadmin,
 * desde su consola (`/api/admin/tenant-experiment`). Las reglas de Firestore
 * impiden que el administrador del negocio las toque desde el navegador.
 *
 * Igual que el «Diseño nuevo» de pos-deluxe: solo un `=== true` literal cuenta
 * como encendido. Un campo ausente, `"true"` o `1` es apagado, así que los
 * negocios que nunca se tocaron siguen viendo exactamente lo de siempre.
 */

export const EXPERIMENTOS = {
  disenoNuevo: {
    nombre: "Diseño nuevo",
    descripcion:
      "La nueva interfaz de Entradas y Salidas. Mismos datos, mismos permisos; solo cambia cómo se ve.",
  },
};

export const esExperimento = (clave) =>
  typeof clave === "string" && Object.hasOwn(EXPERIMENTOS, clave);

/** Lo que trae el documento del negocio, normalizado a booleanos. */
export const experimentosDe = (tenant) =>
  Object.fromEntries(
    Object.keys(EXPERIMENTOS).map((clave) => [clave, tenant?.experimentos?.[clave] === true])
  );

export const disenoNuevoActivo = (tenant) => tenant?.experimentos?.disenoNuevo === true;

/**
 * Vista previa local: solo en desarrollo, para alternar viejo/nuevo sin tocar
 * Firestore. En producción se ignora siempre.
 *   ?diseno=nuevo | ?diseno=viejo   (se recuerda en sessionStorage)
 *   ?diseno=auto                    (vuelve a lo que diga el negocio)
 */
export const CLAVE_VISTA_PREVIA = "es:diseno-vista-previa";

export function vistaPreviaLocal({ produccion, query, almacen }) {
  if (produccion) return null;
  const pedido = query?.diseno;
  if (pedido === "nuevo" || pedido === "viejo") {
    almacen?.setItem(CLAVE_VISTA_PREVIA, pedido);
    return pedido === "nuevo";
  }
  if (pedido === "auto") {
    almacen?.removeItem(CLAVE_VISTA_PREVIA);
    return null;
  }
  const guardado = almacen?.getItem(CLAVE_VISTA_PREVIA);
  if (guardado === "nuevo") return true;
  if (guardado === "viejo") return false;
  return null;
}

/** Atributos para el contenedor del layout. Apagado: ninguno. */
export const atributosDiseno = (activo) => (activo ? { "data-diseno": "nuevo" } : {});

/**
 * Colores de las gráficas del diseño nuevo, como «R, G, B» (las gráficas arman el
 * rgba). Chart.js pinta en <canvas>, que no lee los tokens CSS de globals.css; por
 * eso se repiten aquí. Si cambia un color base allá, cámbialo también aquí.
 *   entrada  = emerald-600 (#059669)
 *   salida   = rose-600    (#e11d48)
 *   generico = slate-500   (#64748b)
 * Se usa el 600 (y no el 700 de los botones): en barras y líneas finas se distingue mejor.
 */
export const COLORES_GRAFICAS = {
  entrada: "5, 150, 105",
  salida: "225, 29, 72",
  generico: "100, 116, 139",
};
