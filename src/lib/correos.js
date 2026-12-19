/** Correos escritos a mano, separados por coma o salto de línea. */
export const separarCorreos = (texto) =>
  String(texto || "")
    .split(/[,\n]/)
    .map((c) => c.trim())
    .filter(Boolean);

/**
 * Los que no tienen forma de correo. Solo sirve para avisar en pantalla: no impide
 * guardar, para no rechazar direcciones raras que sí existen.
 */
export const correosDudosos = (texto) =>
  separarCorreos(texto).filter((c) => !/^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/.test(c));
