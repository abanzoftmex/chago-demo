/**
 * Convierte una fecha tal como llega de Firestore a un Date válido, o null.
 *
 * Según el camino, la misma fecha llega distinta:
 *  - SDK del cliente: Timestamp con toDate() y .seconds
 *  - API del servidor (JSON de un Timestamp de firebase-admin): { _seconds, _nanoseconds }
 *  - Date, texto ISO o milisegundos
 */
export function aFecha(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  let fecha;
  if (typeof valor.toDate === "function") fecha = valor.toDate();
  else if (typeof valor === "object" && !(valor instanceof Date)) {
    const segundos = valor.seconds ?? valor._seconds;
    if (typeof segundos !== "number") return null;
    fecha = new Date(segundos * 1000);
  } else fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}
