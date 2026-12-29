/**
 * Menú del diseño nuevo («Hoy primero»): una sola definición para escritorio y
 * móvil. El Sidebar de siempre no la usa: sigue igual para quien tenga el
 * diseño apagado.
 *
 * Cada entrada pide el MISMO permiso que pedía en el Sidebar, así que nadie ve en
 * el menú nuevo algo que no veía antes (lo verifica tests/unit/navegacion.test.mjs).
 * Las páginas validan su propio permiso: el menú solo decide qué se muestra.
 */

/**
 * @param {(permiso: string) => boolean} puede  `checkPermission` de useAuth.
 * @param {{ desarrollo?: boolean }} opciones
 * @returns {Array<{ id, etiqueta, icono, href?, hijos?: Array<{ etiqueta, href, grupo? }> }>}
 */
export function menuDisenoNuevo(puede, { desarrollo = false } = {}) {
  const solo = (condicion, item) => (condicion ? [item] : []);

  const secciones = [
    { id: "hoy", etiqueta: "Hoy", icono: "hoy", href: "/admin/dashboard" },
    {
      id: "movimientos",
      etiqueta: "Movimientos",
      icono: "movimientos",
      // Capturar, ver el detalle o editar un movimiento también es «Movimientos».
      prefijos: ["/admin/transacciones/nueva-", "/admin/transacciones/detalle/", "/admin/transacciones/editar/"],
      hijos: [
        ...solo(puede("canViewEntradas"), { etiqueta: "Entradas", href: "/admin/transacciones/entradas" }),
        ...solo(puede("canViewSalidas"), { etiqueta: "Salidas", href: "/admin/transacciones/salidas" }),
        ...solo(puede("canViewHistorial"), { etiqueta: "Historial", href: "/admin/transacciones/historial" }),
      ],
    },
    {
      id: "recurrentes",
      etiqueta: "Recurrentes",
      icono: "recurrentes",
      hijos: [
        ...solo(puede("canManageTransactions"), { etiqueta: "Salidas recurrentes", href: "/admin/transacciones/recurrentes" }),
        ...solo(puede("canManageTransactions"), { etiqueta: "Entradas recurrentes", href: "/admin/transacciones/entradas-recurrentes" }),
      ],
    },
    ...solo(puede("canViewReports"), { id: "reportes", etiqueta: "Reportes", icono: "reportes", href: "/admin/reportes" }),
    ...solo(puede("canViewAnalisisIA"), { id: "analisis", etiqueta: "Análisis IA", icono: "analisis", href: "/admin/analisis-ia" }),
    {
      id: "catalogos",
      etiqueta: "Catálogos",
      icono: "catalogos",
      // General → Concepto → Subconcepto es un árbol: cada uno vive dentro del anterior.
      // `nivel` lo dibuja así en el menú (sangría y línea de rama). «Catálogo de
      // cuentas» encabeza el grupo: muestra los tres niveles juntos, en columnas.
      // Solo existe en el diseño nuevo (el Sidebar de siempre no lo enlaza).
      hijos: [
        ...solo(puede("canManageConcepts"), { grupo: "Árbol de cuentas", etiqueta: "Catálogo de cuentas", href: "/admin/catalogos/cuentas" }),
        ...solo(puede("canManageConcepts"), { grupo: "Árbol de cuentas", nivel: 0, etiqueta: "Generales", href: "/admin/catalogos/generales" }),
        ...solo(puede("canManageConcepts"), { grupo: "Árbol de cuentas", nivel: 1, etiqueta: "Conceptos", href: "/admin/catalogos/conceptos" }),
        ...solo(puede("canManageDescriptions"), { grupo: "Árbol de cuentas", nivel: 2, etiqueta: "Subconceptos", href: "/admin/catalogos/subconceptos" }),
        ...solo(puede("canManageProviders"), { grupo: "Otros", etiqueta: "Proveedores", href: "/admin/catalogos/proveedores" }),
        ...solo(puede("canManageSettings"), { grupo: "Otros", etiqueta: "Gestión de catálogos", href: "/admin/configuracion/catalogos" }),
        ...solo(puede("canManageUsers"), { grupo: "Equipo", etiqueta: "Usuarios", href: "/admin/usuarios" }),
      ],
    },
    {
      // En escritorio no es pestaña: va como engrane junto a la foto de perfil
      // (BarraSuperior). En el panel móvil se lista como una sección más.
      id: "configuracion",
      etiqueta: "Configuración",
      icono: "configuracion",
      lugar: "engrane",
      hijos: [
        ...solo(puede("canManageSettings"), { grupo: "Negocio", etiqueta: "Logo", href: "/admin/configuracion/logo" }),
        ...solo(puede("canManageSettings"), { grupo: "Negocio", etiqueta: "Correos de notificación", href: "/admin/configuracion/correos-notificacion" }),
        ...solo(puede("canManageSettings"), { grupo: "Negocio", etiqueta: "Registros de actividad", href: "/admin/configuracion/logs" }),
        ...solo(puede("canManageSettings") && desarrollo, { grupo: "Negocio", etiqueta: "Dev Tools", href: "/admin/configuracion/dev-tools" }),
      ],
    },
  ];

  // Una sección con submenú y sin nada que mostrar no aparece. Cada destino lleva el
  // icono de su página (el mismo del encabezado): una sola tabla, PAGINAS.
  return secciones
    .filter((s) => !s.hijos || s.hijos.length > 0)
    .map((s) => (s.hijos ? { ...s, hijos: s.hijos.map((h) => ({ ...h, icono: paginaDeRuta(h.href)?.icono })) } : s));
}

/**
 * Icono y color de cada página: el encabezado (EncabezadoPagina, IconoPagina) y el
 * menú los leen de aquí. `tipo` da el color del icono: entrada (emerald), salida
 * (rose), ia (degradado morado → violeta) o genérico (slate). Las claves de icono
 * se convierten en componentes en components/layout/disenoNuevo/IconoPagina.js.
 * Las subpáginas (nuevo, editar/[id], detalle/[id]) heredan el de su ruta.
 */
const PAGINAS = [
  { ruta: "/admin/dashboard", icono: "hoy" },
  { ruta: "/admin/transacciones/entradas", icono: "entradas", tipo: "entrada" },
  { ruta: "/admin/transacciones/salidas", icono: "salidas", tipo: "salida" },
  { ruta: "/admin/transacciones/nueva-entrada", icono: "nuevaEntrada", tipo: "entrada" },
  { ruta: "/admin/transacciones/nueva-salida", icono: "nuevaSalida", tipo: "salida" },
  { ruta: "/admin/transacciones/historial", icono: "historial" },
  { ruta: "/admin/transacciones/detalle", icono: "movimiento" },
  { ruta: "/admin/transacciones/editar", icono: "editarMovimiento" },
  { ruta: "/admin/transacciones/recurrentes", icono: "salidasRecurrentes", tipo: "salida" },
  { ruta: "/admin/transacciones/entradas-recurrentes", icono: "entradasRecurrentes", tipo: "entrada" },
  { ruta: "/admin/reportes", icono: "reportes" },
  { ruta: "/admin/analisis-ia", icono: "analisis", tipo: "ia" },
  { ruta: "/admin/catalogos/cuentas", icono: "cuentas" },
  { ruta: "/admin/catalogos/generales", icono: "generales" },
  { ruta: "/admin/catalogos/conceptos", icono: "conceptos" },
  { ruta: "/admin/catalogos/subconceptos", icono: "subconceptos" },
  { ruta: "/admin/catalogos/descripciones", icono: "descripciones" },
  { ruta: "/admin/catalogos/proveedores", icono: "proveedores" },
  { ruta: "/admin/configuracion/catalogos", icono: "gestionCatalogos" },
  { ruta: "/admin/configuracion/logo", icono: "logo" },
  { ruta: "/admin/configuracion/correos-notificacion", icono: "correos" },
  { ruta: "/admin/configuracion/logs", icono: "registros" },
  { ruta: "/admin/configuracion/dev-tools", icono: "herramientas" },
  { ruta: "/admin/usuarios", icono: "usuarios" },
  { ruta: "/admin/mi-perfil", icono: "perfil" },
].sort((a, b) => b.ruta.length - a.ruta.length); // la ruta más larga gana

/** `{ icono, tipo }` de la página en `pathname` (acepta rutas de Next con [id]), o null. */
export function paginaDeRuta(pathname = "") {
  const pagina = PAGINAS.find((p) => pathname === p.ruta || pathname.startsWith(p.ruta + "/"));
  return pagina ? { icono: pagina.icono, tipo: pagina.tipo || "generico" } : null;
}

/** ¿La ruta actual cae en este destino? Coincidencia exacta: /admin/configuracion no marca /admin/configuracion/logo. */
export const esRutaActiva = (pathname, href) => pathname === href;

/** ¿La ruta actual cae en esta sección? Incluye sus subpáginas (…/recurrentes/nuevo, …/editar/[id]). */
export const seccionActiva = (pathname, seccion) => {
  const dentro = (href) => pathname === href || pathname.startsWith(href + "/");
  if (seccion.href) return dentro(seccion.href);
  return (
    seccion.hijos.some((h) => dentro(h.href)) ||
    (seccion.prefijos || []).some((prefijo) => pathname.startsWith(prefijo))
  );
};

/** Botón «Registrar»: solo para quien puede capturar. */
export const accionesRegistrar = (puede) =>
  puede("canManageTransactions")
    ? [
        { tipo: "entrada", etiqueta: "Registrar entrada", href: "/admin/transacciones/nueva-entrada" },
        { tipo: "salida", etiqueta: "Registrar salida", href: "/admin/transacciones/nueva-salida" },
      ]
    : [];

/**
 * Migas para la barra nueva. Las páginas las pasan con dos formas heredadas
 * ({ name } o { label }) y a veces con href "#" o con la página actual enlazada.
 * Aquí se normalizan: texto siempre presente, sin enlaces muertos, la última
 * miga es la página actual (sin enlace) y el inicio se llama «Hoy», como la pestaña.
 */
export function normalizarMigas(migas = []) {
  const limpias = migas
    .map((m) => ({
      nombre: m?.href === "/admin/dashboard" ? "Hoy" : String(m?.name ?? m?.label ?? "").trim(),
      href: m?.href && m.href !== "#" ? m.href : null,
    }))
    .filter((m) => m.nombre);
  if (limpias.length) limpias[limpias.length - 1].href = null;
  return limpias;
}
