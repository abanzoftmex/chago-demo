/**
 * «Hay una versión nueva», como en los puntos de venta.
 *
 * Cada compilación lleva una marca (`NEXT_PUBLIC_VERSION`, ver next.config.mjs)
 * grabada en lo que baja el navegador. `/api/version` dice la de la versión
 * publicada: si no coinciden, hay una nueva. Se pregunta a una ruta y no al HTML
 * porque las páginas sí se guardan en caché.
 */

/** La marca de lo que corre en este navegador. Vacía en desarrollo: no se avisa. */
export const VERSION_LOCAL = process.env.NEXT_PUBLIC_VERSION || "";

/** Solo si existen las dos marcas: que el servidor no conteste no es «hay una nueva». */
export const hayVersionNueva = (local, publicada) =>
  typeof publicada === "string" && Boolean(local) && Boolean(publicada) && local !== publicada;

/** En el acceso no hay nada abierto que actualizar. */
export const seAvisaEn = (ruta) => ruta !== "/login";
