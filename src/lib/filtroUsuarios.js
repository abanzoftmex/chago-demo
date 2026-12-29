/**
 * Filtro de la lista de usuarios (pages/admin/usuarios.js): por texto (nombre o
 * correo, sin importar mayúsculas ni acentos), por rol y por estado.
 */

export const ROLES_USUARIO = [
  { valor: "todos", etiqueta: "Todos los roles" },
  { valor: "admin", etiqueta: "Administrador" },
  { valor: "contador", etiqueta: "Contador" },
  { valor: "viewer", etiqueta: "Visualizador" },
];

export const ESTADOS_USUARIO = [
  { valor: "todos", etiqueta: "Todos" },
  { valor: "activos", etiqueta: "Activos" },
  { valor: "inactivos", etiqueta: "Inactivos" },
];

const normalizar = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** El rol del usuario en este negocio (la lista lo trae como tenantRole o role). */
export const rolDe = (u) => u?.tenantRole || u?.role || null;

/**
 * @param {object[]} usuarios
 * @param {{ texto?: string, rol?: string, estado?: "todos"|"activos"|"inactivos" }} filtros
 */
export function filtrarUsuarios(usuarios = [], { texto = "", rol = "todos", estado = "todos" } = {}) {
  const q = normalizar(texto);
  return usuarios.filter((u) => {
    if (q && !normalizar(`${u.displayName || ""} ${u.email || ""}`).includes(q)) return false;
    if (rol !== "todos" && rolDe(u) !== rol) return false;
    const activo = u.isActive !== false;
    if (estado === "activos" && !activo) return false;
    if (estado === "inactivos" && activo) return false;
    return true;
  });
}
