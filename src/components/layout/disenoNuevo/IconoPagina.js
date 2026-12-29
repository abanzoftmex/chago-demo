/**
 * Diseño nuevo · icono de cada página: va a la izquierda del título
 * (EncabezadoPagina) y, en chico, junto a cada destino del menú (BarraSuperior).
 *
 * Qué icono y qué color le toca a cada ruta lo dice `paginaDeRuta` (lib/navegacion.js).
 * Aquí solo se convierten esas claves en iconos de lucide. Colores base
 * (globals.css): entrada = emerald, salida = rose, genérico = slate y la IA con su
 * degradado morado → violeta.
 *
 * Con el diseño apagado no pinta nada: las páginas de siempre lo pueden llevar
 * dentro de su título sin cambiar.
 */

import { useRouter } from "next/router";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChartColumn,
  CircleMinus,
  CirclePlus,
  CircleUser,
  Columns3,
  FilePen,
  FileSpreadsheet,
  FolderOpen,
  History,
  ImageIcon,
  Layers,
  Mail,
  NotebookText,
  Receipt,
  Repeat,
  ScrollText,
  Sparkles,
  Tag,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import { paginaDeRuta } from "../../../lib/navegacion";
import { useDisenoNuevo } from "../../../lib/hooks/useDisenoNuevo";

export const ICONOS_PAGINA = {
  hoy: CalendarDays,
  entradas: ArrowDownLeft,
  salidas: ArrowUpRight,
  nuevaEntrada: CirclePlus,
  nuevaSalida: CircleMinus,
  historial: History,
  movimiento: Receipt,
  editarMovimiento: FilePen,
  salidasRecurrentes: Repeat,
  entradasRecurrentes: Repeat,
  reportes: ChartColumn,
  analisis: Sparkles,
  cuentas: Columns3,
  generales: Layers,
  conceptos: FolderOpen,
  subconceptos: Tag,
  descripciones: NotebookText,
  proveedores: Truck,
  gestionCatalogos: FileSpreadsheet,
  logo: ImageIcon,
  correos: Mail,
  registros: ScrollText,
  herramientas: Wrench,
  usuarios: Users,
  perfil: CircleUser,
};

const FONDO_POR_TIPO = {
  entrada: "bg-entrada shadow-emerald-900/20",
  salida: "bg-salida shadow-rose-900/20",
  ia: "bg-gradient-to-r from-purple-600 to-violet-600 shadow-violet-500/30",
  generico: "bg-generico shadow-slate-900/20",
};

/** Color del icono en el menú: el del tipo, más claro que el del título. */
export const TONO_MENU = {
  entrada: "text-entrada",
  salida: "text-salida",
  ia: "text-violet-600",
  generico: "text-gray-500",
};

/**
 * @param {{ icono?: string, tipo?: string, className?: string }} props
 *   Sin `icono` ni `tipo` se toman de la ruta actual. Una página que no está en la
 *   tabla (o con el diseño apagado) no muestra nada.
 */
export default function IconoPagina({ icono, tipo, className = "" }) {
  const { pathname } = useRouter();
  const disenoNuevo = useDisenoNuevo();
  const deRuta = paginaDeRuta(pathname);
  const clave = icono || deRuta?.icono;
  const Icono = ICONOS_PAGINA[clave];
  if (!disenoNuevo || !Icono) return null;
  const fondo = FONDO_POR_TIPO[tipo || deRuta?.tipo] || FONDO_POR_TIPO.generico;
  return (
    <span
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-2xl align-middle text-white shadow-sm ${fondo} ${className}`}
      aria-hidden="true"
    >
      <Icono className="size-5" strokeWidth={2} />
    </span>
  );
}
