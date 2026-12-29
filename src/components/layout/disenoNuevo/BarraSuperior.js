/**
 * Diseño nuevo («Hoy primero») · barra superior.
 *
 * Reemplaza al Sidebar + Header SOLO cuando el negocio tiene el diseño nuevo
 * (AdminLayout decide). El menú sale de `lib/navegacion.js`: una definición para
 * escritorio (pestañas con submenú) y móvil (panel lateral).
 */

import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Panel from "@radix-ui/react-dialog";
import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronDown,
  CircleUser,
  FolderTree,
  LogOut,
  Menu as IconoMenu,
  Settings,
  Minus,
  Plus,
  Repeat,
  Settings2,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../../../context/AuthContextMultiTenant";
import { useLogoUrl } from "../../../lib/hooks/useLogoUrl";
import { menuDisenoNuevo, seccionActiva, esRutaActiva, accionesRegistrar, normalizarMigas, paginaDeRuta } from "../../../lib/navegacion";
import { ICONOS_PAGINA, TONO_MENU } from "./IconoPagina";

const ICONOS = {
  hoy: CalendarDays,
  movimientos: ArrowLeftRight,
  recurrentes: Repeat,
  reportes: ChartColumn,
  analisis: Sparkles,
  catalogos: FolderTree,
  configuracion: Settings2,
};

const NOMBRES_DE_ROL = {
  admin: "Administrador",
  contador: "Contador",
  viewer: "Visor",
  administrativo: "Administrador",
  director_general: "Director General",
};
const nombreDeRol = (rol) => NOMBRES_DE_ROL[rol] || rol || "Sin rol";

const estiloMenu =
  "z-50 min-w-[220px] rounded-2xl border border-gray-200 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(28,25,23,0.25)]";
const estiloOpcion =
  "flex w-full cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-gray-700 outline-none data-[highlighted]:bg-gray-100 data-[highlighted]:text-gray-900";

/** Agrupa los hijos por `grupo`, conservando el orden. */
function porGrupo(hijos) {
  const grupos = [];
  for (const hijo of hijos) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.nombre === (hijo.grupo || null)) ultimo.items.push(hijo);
    else grupos.push({ nombre: hijo.grupo || null, items: [hijo] });
  }
  return grupos;
}

/**
 * Rama del árbol General → Concepto → Subconcepto: sangría por nivel y una línea en
 * «L» que sale del renglón de arriba, para que se lea uno dentro del otro.
 * Sin `nivel` (entradas sueltas) no pinta nada.
 */
function Rama({ nivel }) {
  if (nivel === undefined) return null;
  if (nivel === 0) return <span className="size-1.5 shrink-0 rounded-full bg-generico" aria-hidden="true" />;
  return (
    <span className="flex shrink-0 items-center" style={{ paddingLeft: `${(nivel - 1) * 14}px` }} aria-hidden="true">
      <span className="-mt-3 ml-0.5 h-4 w-2.5 rounded-bl-sm border-b border-l border-gray-300" />
    </span>
  );
}

/** Icono del destino en el menú: el mismo de su página, en chico y en el color de su tipo. */
function IconoDestino({ href, activo = false }) {
  const pagina = paginaDeRuta(href);
  const Icono = ICONOS_PAGINA[pagina?.icono];
  if (!Icono) return null;
  return <Icono className={`size-4 shrink-0 ${activo ? "text-current" : TONO_MENU[pagina.tipo]}`} aria-hidden="true" />;
}

function Logo() {
  const { logoUrl, isLoading } = useLogoUrl();
  if (isLoading) return <div className="size-8 animate-pulse rounded-lg bg-gray-100" />;
  if (logoUrl) return <img src={logoUrl} alt="Logo" className="h-8 w-auto max-w-[96px] rounded-lg object-contain" />;
  return (
    <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-[11px] font-bold tracking-wider text-primary-foreground">
      EYS
    </div>
  );
}

/** Opciones de un submenú, por grupo (pestañas y engrane). */
function OpcionesSubmenu({ seccion, pathname }) {
  return porGrupo(seccion.hijos).map((grupo, i) => (
    <Fragment key={grupo.nombre || i}>
      {i > 0 && <Menu.Separator className="my-1.5 h-px bg-gray-100" />}
      {grupo.nombre && (
        <Menu.Label className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          {grupo.nombre}
        </Menu.Label>
      )}
      {grupo.items.map((hijo) => (
        <Menu.Item key={hijo.href} asChild>
          <Link href={hijo.href} className={estiloOpcion} aria-current={esRutaActiva(pathname, hijo.href) ? "page" : undefined}>
            <Rama nivel={hijo.nivel} />
            <IconoDestino href={hijo.href} />
            <span className="flex-1">{hijo.etiqueta}</span>
            {esRutaActiva(pathname, hijo.href) && <Check className="size-4 text-generico" aria-hidden="true" />}
          </Link>
        </Menu.Item>
      ))}
    </Fragment>
  ));
}

/** Configuración: un engrane junto a la foto de perfil (escritorio). */
function MenuEngrane({ seccion, pathname }) {
  if (!seccion) return null;
  const activa = seccionActiva(pathname, seccion);
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={seccion.etiqueta}
        title={seccion.etiqueta}
        className={`hidden size-10 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring lg:flex ${
          activa
            ? "bg-generico text-white hover:bg-generico-hover data-[state=open]:bg-generico-hover"
            : "text-gray-700 hover:bg-gray-100 hover:text-gray-900 data-[state=open]:bg-gray-100"
        }`}
      >
        <Settings className="size-5" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className={estiloMenu}>
          <Menu.Label className="px-3 pb-1 pt-2 text-sm font-semibold text-gray-900">{seccion.etiqueta}</Menu.Label>
          <OpcionesSubmenu seccion={seccion} pathname={pathname} />
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Pestana({ seccion, pathname }) {
  const Icono = ICONOS[seccion.icono];
  const activa = seccionActiva(pathname, seccion);
  const clase = `inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    activa ? "bg-generico text-white" : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
  }`;

  if (seccion.href) {
    return (
      <Link href={seccion.href} className={clase} aria-current={activa ? "page" : undefined}>
        <Icono className="hidden size-4 xl:block" strokeWidth={2} aria-hidden="true" />
        {seccion.etiqueta}
      </Link>
    );
  }

  return (
    <Menu.Root modal={false}>
      {/* Abierta: la activa se oscurece (sigue con texto blanco); las demás, fondo claro.
          Antes la activa tomaba las dos clases y quedaba beige con letra blanca. */}
      <Menu.Trigger className={`${clase} ${activa ? "data-[state=open]:bg-generico-hover" : "data-[state=open]:bg-gray-100"}`}>
        <Icono className="hidden size-4 xl:block" strokeWidth={2} aria-hidden="true" />
        {seccion.etiqueta}
        <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="start" sideOffset={8} className={estiloMenu}>
          <OpcionesSubmenu seccion={seccion} pathname={pathname} />
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function BotonRegistrar({ acciones }) {
  if (acciones.length === 0) return null;
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="inline-flex h-10 items-center gap-2 rounded-full bg-generico px-4 text-sm font-semibold text-white outline-none transition-colors hover:bg-generico-hover data-[state=open]:bg-generico-hover focus-visible:ring-2 focus-visible:ring-generico focus-visible:ring-offset-2">
        <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
        Registrar
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className={estiloMenu}>
          {acciones.map((accion) => {
            const Icono = accion.tipo === "entrada" ? Plus : Minus;
            return (
              <Menu.Item key={accion.href} asChild>
                <Link href={accion.href} className={estiloOpcion}>
                  <span
                    className={`flex size-7 items-center justify-center rounded-lg ${
                      accion.tipo === "entrada" ? "bg-entrada text-white" : "bg-salida text-white"
                    }`}
                  >
                    <Icono className="size-4" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  {accion.etiqueta}
                </Link>
              </Menu.Item>
            );
          })}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function MenuUsuario() {
  const router = useRouter();
  const { user, logout, userRole, tenantInfo, misNegocios, cambiarNegocio } = useAuth();
  const variosNegocios = Array.isArray(misNegocios) && misNegocios.length > 1;
  const inicial = user?.email?.charAt(0).toUpperCase() || "U";

  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label="Menú de usuario"
        className="flex size-10 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-800 outline-none transition-colors hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {inicial}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className={`${estiloMenu} w-72`}>
          <div className="px-3 pb-2 pt-2">
            <div className="truncate text-sm font-semibold text-gray-900">{user?.email || "Usuario"}</div>
            <div className="mt-0.5 truncate text-xs text-gray-600">
              {nombreDeRol(userRole)}
              {tenantInfo?.nombreEmpresa ? ` · ${tenantInfo.nombreEmpresa}` : ""}
            </div>
          </div>
          {variosNegocios && (
            <>
              <Menu.Separator className="my-1.5 h-px bg-gray-100" />
              <Menu.Label className="px-3 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Mis negocios
              </Menu.Label>
              {misNegocios.map((negocio) => {
                const activo = negocio.id === tenantInfo?.id;
                return (
                  <Menu.Item
                    key={negocio.id}
                    disabled={activo}
                    onSelect={() => cambiarNegocio(negocio.id)}
                    className={`${estiloOpcion} data-[disabled]:cursor-default`}
                  >
                    <Building2 className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{negocio.nombre}</span>
                    {activo ? (
                      <Check className="size-4 shrink-0 text-blue-600" aria-label="Negocio actual" />
                    ) : (
                      <span className="shrink-0 text-xs text-gray-500">{nombreDeRol(negocio.role)}</span>
                    )}
                  </Menu.Item>
                );
              })}
            </>
          )}
          <Menu.Separator className="my-1.5 h-px bg-gray-100" />
          <Menu.Item onSelect={() => router.push("/admin/mi-perfil")} className={estiloOpcion}>
            <CircleUser className="size-4" aria-hidden="true" />
            Mi perfil
          </Menu.Item>
          <Menu.Item onSelect={() => logout()} className={estiloOpcion}>
            <LogOut className="size-4" aria-hidden="true" />
            Cerrar sesión
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** Móvil y tableta: todo el menú en un panel lateral. */
function PanelMovil({ menu, acciones, pathname }) {
  const [abierto, setAbierto] = useState(false);
  const enlace = (href, etiqueta, nivel = 0, Icono = null, rama) => {
    const activo = esRutaActiva(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        onClick={() => setAbierto(false)}
        aria-current={activo ? "page" : undefined}
        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] ${nivel ? "pl-10" : ""} ${
          activo ? "bg-generico font-semibold text-white" : "text-gray-700 hover:bg-gray-100"
        }`}
      >
        {Icono && <Icono className="size-4 shrink-0" aria-hidden="true" />}
        <Rama nivel={rama} />
        {nivel > 0 && <IconoDestino href={href} activo={activo} />}
        {etiqueta}
      </Link>
    );
  };

  return (
    <Panel.Root open={abierto} onOpenChange={setAbierto}>
      <Panel.Trigger
        aria-label="Abrir menú"
        className="flex size-10 items-center justify-center rounded-full text-gray-700 outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        <IconoMenu className="size-5" aria-hidden="true" />
      </Panel.Trigger>
      <Panel.Portal>
        <Panel.Overlay className="fixed inset-0 z-40 bg-gray-950/40" />
        <Panel.Content className="fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-sm flex-col bg-gray-50 shadow-xl outline-none">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <Panel.Title className="text-base font-semibold text-gray-900">Menú</Panel.Title>
            <Panel.Description className="sr-only">Secciones de la aplicación</Panel.Description>
            <Panel.Close
              aria-label="Cerrar menú"
              className="flex size-10 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100"
            >
              <X className="size-5" aria-hidden="true" />
            </Panel.Close>
          </div>
          {acciones.length > 0 && (
            <div className="grid grid-cols-2 gap-2 border-b border-gray-200 p-4">
              {acciones.map((accion) => (
                <Link
                  key={accion.href}
                  href={accion.href}
                  onClick={() => setAbierto(false)}
                  className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold ${
                    accion.tipo === "entrada"
                      ? "bg-entrada text-white hover:bg-entrada-hover"
                      : "bg-salida text-white hover:bg-salida-hover"
                  }`}
                >
                  {accion.tipo === "entrada" ? <Plus className="size-4" aria-hidden="true" /> : <Minus className="size-4" aria-hidden="true" />}
                  {accion.tipo === "entrada" ? "Entrada" : "Salida"}
                </Link>
              ))}
            </div>
          )}
          <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Principal">
            {menu.map((seccion) => {
              const Icono = ICONOS[seccion.icono];
              if (seccion.href) {
                return <div key={seccion.id}>{enlace(seccion.href, seccion.etiqueta, 0, Icono)}</div>;
              }
              return (
                <div key={seccion.id} className="pt-3">
                  <div className="flex items-center gap-2 px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <Icono className="size-4" aria-hidden="true" />
                    {seccion.etiqueta}
                  </div>
                  {porGrupo(seccion.hijos).map((grupo, i) => (
                    <div key={grupo.nombre || i}>
                      {grupo.nombre && <div className="px-3 pb-1 pt-2 text-xs text-gray-500">{grupo.nombre}</div>}
                      {grupo.items.map((hijo) => enlace(hijo.href, hijo.etiqueta, 1, null, hijo.nivel))}
                    </div>
                  ))}
                </div>
              );
            })}
          </nav>
        </Panel.Content>
      </Panel.Portal>
    </Panel.Root>
  );
}

export default function BarraSuperior({ breadcrumbs = [] }) {
  const router = useRouter();
  const { checkPermission, tenantInfo } = useAuth();
  const menu = menuDisenoNuevo(checkPermission, { desarrollo: process.env.NODE_ENV === "development" });
  const acciones = accionesRegistrar(checkPermission);
  const migas = normalizarMigas(breadcrumbs);

  return (
    <header className="shrink-0 border-b border-gray-200 bg-gray-50">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <PanelMovil menu={menu} acciones={acciones} pathname={router.pathname} />
        {/* Logo y, debajo, el nombre del negocio (en todos los tamaños: apilado ocupa
            poco ancho y deja lugar a las pestañas). */}
        <Link
          href="/admin/dashboard"
          className="flex min-w-0 shrink-0 flex-col items-start gap-0.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Logo />
          <span className="max-w-[120px] truncate text-[11px] font-semibold leading-tight text-gray-700 xl:max-w-[160px]">
            {tenantInfo?.nombreEmpresa || "Entradas y Salidas"}
          </span>
        </Link>
        <nav className="ml-1 hidden items-center gap-0.5 lg:flex xl:ml-2 xl:gap-1" aria-label="Principal">
          {menu
            .filter((seccion) => seccion.lugar !== "engrane")
            .map((seccion) => (
              <Pestana key={seccion.id} seccion={seccion} pathname={router.pathname} />
            ))}
        </nav>
        <div className="flex-1" />
        <BotonRegistrar acciones={acciones} />
        <MenuEngrane seccion={menu.find((seccion) => seccion.lugar === "engrane")} pathname={router.pathname} />
        <MenuUsuario />
      </div>
      {/* Una sola miga («Inicio») no orienta a nadie: solo con dos o más. */}
      {migas.length > 1 && (
        <nav aria-label="Ruta" className="mx-auto max-w-[1440px] px-4 pb-3 sm:px-6 lg:px-8">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-gray-600">
            {migas.map((miga, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true">/</span>}
                {miga.href ? (
                  <Link href={miga.href} className="hover:text-gray-900 hover:underline">
                    {miga.nombre}
                  </Link>
                ) : (
                  <span aria-current={i === migas.length - 1 ? "page" : undefined} className="font-medium text-gray-900">
                    {miga.nombre}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
    </header>
  );
}
