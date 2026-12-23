/**
 * Nombre del negocio (`tenants/{id}.nombreEmpresa`): cómo se limpia y qué se acepta
 * cuando el administrador lo cambia desde Mi perfil. Pura: se prueba sin Firestore.
 */

export const LARGO_MINIMO_NOMBRE = 2;
export const LARGO_MAXIMO_NOMBRE = 80;

/** Sin espacios al principio ni al final, y nunca dos seguidos. */
export const limpiarNombreNegocio = (valor) => String(valor ?? "").replace(/\s+/g, " ").trim();

/**
 * @returns {{ ok: true, nombre: string } | { ok: false, error: string }}
 */
export function validarNombreNegocio(valor) {
  const nombre = limpiarNombreNegocio(valor);
  if (nombre.length < LARGO_MINIMO_NOMBRE) {
    return { ok: false, error: `Escribe al menos ${LARGO_MINIMO_NOMBRE} caracteres.` };
  }
  if (nombre.length > LARGO_MAXIMO_NOMBRE) {
    return { ok: false, error: `Usa como máximo ${LARGO_MAXIMO_NOMBRE} caracteres.` };
  }
  return { ok: true, nombre };
}

/** Solo el rol `admin` del negocio puede renombrarlo (lo mismo exigen las reglas de Firestore). */
export const puedeRenombrarNegocio = (rol) => rol === "admin";
