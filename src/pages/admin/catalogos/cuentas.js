import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { Search, TriangleAlert } from "lucide-react";
import AdminLayout from "../../../components/layout/AdminLayout";
import EncabezadoPagina, { BotonPrincipal } from "../../../components/layout/disenoNuevo/EncabezadoPagina";
import { Columna, Elemento, InsigniaTipo, RutaCuenta, Vacio } from "../../../components/catalogos/disenoNuevo/ColumnasCuentas";
import GeneralModal from "../../../components/forms/GeneralModal";
import ConceptModal from "../../../components/forms/ConceptModal";
import SubconceptModal from "../../../components/forms/SubconceptModal";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContextMultiTenant";
import { generalService } from "../../../lib/services/generalService";
import { conceptService } from "../../../lib/services/conceptService";
import { subconceptService } from "../../../lib/services/subconceptService";
import { construirArbol, faltaEnConcepto, faltaEnGeneral, filtrarArbol, motivoNoEliminar } from "../../../lib/arbolCuentas";

/**
 * Catálogo de cuentas (diseño nuevo, menú Catálogos).
 *
 * Una sola pantalla para el árbol General → Concepto → Subconcepto, en columnas:
 * se ve que una cuenta tiene tres niveles y en cuál le falta algo. Usa los mismos
 * formularios y services que las listas de Generales, Conceptos y Subconceptos,
 * que siguen existiendo. Los permisos son los de esas listas.
 */

const breadcrumbs = [
  { name: "Hoy", href: "/admin/dashboard" },
  { name: "Catálogos" },
  { name: "Catálogo de cuentas" },
];

const FILTROS_TIPO = [
  { valor: "todos", etiqueta: "Todos" },
  { valor: "entrada", etiqueta: "Entradas" },
  { valor: "salida", etiqueta: "Salidas" },
  { valor: "ambos", etiqueta: "Ambos" },
];

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export default function CatalogoCuentasPage() {
  const router = useRouter();
  const toast = useToast();
  const { user, userRole, loading: authLoading, tenantInfo, checkPermission } = useAuth();
  const tenantId = tenantInfo?.id;

  const puedeVer = checkPermission?.("canManageConcepts");
  const puedeSubconceptos = checkPermission?.("canManageDescriptions");
  // Mismas reglas que las listas de siempre (generales.js, conceptos.js, subconceptos.js).
  const rolSinBorrar = userRole === "contador" || userRole === "director_general";
  const puedeBorrar = {
    general: !rolSinBorrar,
    concepto: tenantInfo?.role === "admin" || tenantInfo?.role === "contador",
    subconcepto: !rolSinBorrar,
  };

  const [catalogos, setCatalogos] = useState({ generales: [], conceptos: [], subconceptos: [] });
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);

  const [tipo, setTipo] = useState("todos");
  const [texto, setTexto] = useState("");
  const [soloIncompletos, setSoloIncompletos] = useState(false);

  const [sel, setSel] = useState({ general: null, concepto: null, subconcepto: null });
  const [vistaMovil, setVistaMovil] = useState(0);

  const [modal, setModal] = useState(null); // { nivel, item? }
  const [borrar, setBorrar] = useState(null); // { nivel, item }
  const [errorDialog, setErrorDialog] = useState(null);

  useEffect(() => {
    if (!authLoading && !user) router.push("/login");
  }, [authLoading, user, router]);

  const cargar = useCallback(async () => {
    if (!tenantId) return;
    setCargando(true);
    setErrorCarga(null);
    try {
      const [generales, conceptos, subconceptos] = await Promise.all([
        generalService.getAll(tenantId),
        conceptService.getAll(tenantId),
        subconceptService.getAll(tenantId),
      ]);
      setCatalogos({ generales, conceptos, subconceptos });
    } catch (err) {
      console.error("Error cargando el catálogo de cuentas:", err);
      setErrorCarga(err.message || "No se pudo cargar el catálogo");
    } finally {
      setCargando(false);
    }
  }, [tenantId]);

  useEffect(() => {
    if (user && tenantId) cargar();
  }, [user, tenantId, cargar]);

  const arbol = useMemo(() => construirArbol(catalogos), [catalogos]);
  const visibles = useMemo(
    () => filtrarArbol(arbol.generales, { tipo, texto, soloIncompletos }),
    [arbol, tipo, texto, soloIncompletos]
  );

  // Lo elegido se busca en lo visible: si un filtro lo esconde, la columna siguiente se vacía.
  const general = visibles.find((g) => g.id === sel.general) || null;
  const concepto = general?.conceptos.find((c) => c.id === sel.concepto) || null;
  const subconcepto = concepto?.subconceptos.find((s) => s.id === sel.subconcepto) || null;

  const elegirGeneral = (id) => {
    setSel({ general: id, concepto: null, subconcepto: null });
    setVistaMovil(1);
  };
  const elegirConcepto = (id) => {
    setSel((s) => ({ ...s, concepto: id, subconcepto: null }));
    setVistaMovil(2);
  };
  const elegirSubconcepto = (id) => setSel((s) => ({ ...s, subconcepto: id }));

  // Al crear algo, queda elegido: así el siguiente paso (el nivel de abajo) queda a la vista.
  const alGuardar = async (nivel, resultado, eraNuevo) => {
    await cargar();
    if (!eraNuevo || !resultado?.id) return;
    if (nivel === "general") {
      setTipo("todos");
      setTexto("");
      setSoloIncompletos(false);
      elegirGeneral(resultado.id);
      toast?.success?.("General creado. Ahora agrégale un Concepto.");
    } else if (nivel === "concepto") {
      setSel({ general: resultado.generalId || sel.general, concepto: resultado.id, subconcepto: null });
      setVistaMovil(2);
      toast?.success?.("Concepto creado. Ahora agrégale un Subconcepto.");
    } else {
      const padre = catalogos.conceptos.find((c) => c.id === resultado.conceptId);
      setSel({ general: padre?.generalId || sel.general, concepto: resultado.conceptId || sel.concepto, subconcepto: resultado.id });
      toast?.success?.("Subconcepto creado: la cuenta está completa.");
    }
  };

  const pedirBorrar = (nivel, item) => {
    const motivo = motivoNoEliminar(item, nivel);
    if (motivo) setErrorDialog(motivo);
    else setBorrar({ nivel, item });
  };

  const confirmarBorrar = async () => {
    const { nivel, item } = borrar;
    setBorrar(null);
    try {
      if (nivel === "general") await generalService.delete(item.id, tenantId, { role: userRole });
      else if (nivel === "concepto") await conceptService.delete(item.id, tenantId);
      else await subconceptService.delete(item.id, tenantId, { role: userRole });
      if (sel[nivel] === item.id) {
        setSel((s) =>
          nivel === "general"
            ? { general: null, concepto: null, subconcepto: null }
            : nivel === "concepto"
            ? { ...s, concepto: null, subconcepto: null }
            : { ...s, subconcepto: null }
        );
      }
      await cargar();
    } catch (err) {
      setErrorDialog(err.message || "No se pudo eliminar");
    }
  };

  const acciones = (nivel, item, puedeEditar = true) => ({
    onEditar: puedeEditar ? () => setModal({ nivel, item }) : undefined,
    onEliminar: puedeBorrar[nivel] && puedeEditar ? () => pedirBorrar(nivel, item) : undefined,
    motivoNoEliminar: motivoNoEliminar(item, nivel),
  });

  const { resumen, huerfanos } = arbol;
  const porCompletar = resumen.generalesIncompletos;
  const hayFiltros = tipo !== "todos" || texto || soloIncompletos;

  if (authLoading || (user && !tenantId)) {
    return (
      <AdminLayout title="Catálogo de cuentas" breadcrumbs={breadcrumbs}>
        <div className="flex h-64 items-center justify-center">
          <div className="size-8 animate-spin rounded-full border-b-2 border-gray-600" />
        </div>
      </AdminLayout>
    );
  }

  if (!puedeVer) {
    return (
      <AdminLayout title="Catálogo de cuentas" breadcrumbs={breadcrumbs}>
        <div className="rounded-3xl border border-gray-200 bg-white p-8 text-center text-gray-600">
          No tienes permiso para administrar el catálogo de cuentas.
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Catálogo de cuentas" breadcrumbs={breadcrumbs}>
      <div className="space-y-5">
        <EncabezadoPagina
          titulo="Catálogo de cuentas"
          descripcion="Cada cuenta se arma en tres niveles: General › Concepto › Subconcepto"
          acciones={
            <BotonPrincipal onClick={() => setModal({ nivel: "general" })}>Nuevo General</BotonPrincipal>
          }
        />

        {/* Cómo se lee el árbol, con un ejemplo, y cuánto falta por completar */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-3xl bg-generico-suave px-5 py-4">
          <p className="max-w-2xl text-sm text-gray-700">
            Para registrar un movimiento se necesitan los tres niveles. Por ejemplo:{" "}
            <span className="font-semibold text-gray-900">Renta › Locales › Local 01-010 Tortas Doña Pily</span>. Un
            General o un Concepto solos todavía no se pueden usar.
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-white px-3 py-1 font-medium text-gray-800">
              {plural(resumen.cuentas, "cuenta completa", "cuentas completas")}
            </span>
            {porCompletar > 0 && (
              <button
                type="button"
                onClick={() => setSoloIncompletos((v) => !v)}
                aria-pressed={soloIncompletos}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
                  soloIncompletos ? "bg-amber-600 text-white" : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                }`}
              >
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {plural(porCompletar, "General por completar", "Generales por completar")}
              </button>
            )}
          </div>
        </div>

        {/* Conceptos o subconceptos sueltos: no se ven en las columnas y no se pueden usar */}
        {huerfanos.conceptos.length + huerfanos.subconceptos.length > 0 && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 px-5 py-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <TriangleAlert className="size-4" aria-hidden="true" />
              Hay elementos sin su nivel de arriba
            </p>
            <p className="mt-1 text-sm text-amber-800">
              No aparecen en las columnas ni se pueden usar hasta asignarles su{" "}
              {huerfanos.conceptos.length ? "General" : "Concepto"}. Edítalos para elegirlo.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {huerfanos.conceptos.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setModal({ nivel: "concepto", item: c })}
                    className="rounded-full border border-amber-300 bg-white px-3 py-1 text-sm text-amber-900 hover:bg-amber-100"
                  >
                    Concepto · {c.name}
                  </button>
                </li>
              ))}
              {huerfanos.subconceptos.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => puedeSubconceptos && setModal({ nivel: "subconcepto", item: s })}
                    disabled={!puedeSubconceptos}
                    className="rounded-full border border-amber-300 bg-white px-3 py-1 text-sm text-amber-900 hover:bg-amber-100 disabled:cursor-default"
                  >
                    Subconcepto · {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-56 flex-1 sm:max-w-sm">
            <span className="sr-only">Buscar en el catálogo</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Buscar en los tres niveles…"
              className="min-h-10 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 text-sm focus:border-gray-500 focus:outline-none focus:ring-2 focus:ring-generico/30"
            />
          </label>
          <div role="group" aria-label="Tipo de General" className="flex rounded-xl border border-gray-300 bg-white p-0.5">
            {FILTROS_TIPO.map((f) => (
              <button
                key={f.valor}
                type="button"
                onClick={() => setTipo(f.valor)}
                aria-pressed={tipo === f.valor}
                className={`min-h-9 rounded-[10px] px-3 text-sm font-medium transition-colors ${
                  tipo === f.valor ? "bg-generico text-white" : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                {f.etiqueta}
              </button>
            ))}
          </div>
          {hayFiltros && (
            <button
              type="button"
              onClick={() => {
                setTipo("todos");
                setTexto("");
                setSoloIncompletos(false);
              }}
              className="min-h-9 rounded-lg px-2 text-sm font-medium text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline"
            >
              Quitar filtros
            </button>
          )}
        </div>

        <RutaCuenta general={general} concepto={concepto} subconcepto={subconcepto} />

        {errorCarga ? (
          <div className="rounded-3xl border border-gray-200 bg-white p-8 text-center">
            <p className="font-semibold text-gray-900">No se pudo cargar el catálogo</p>
            <p className="mt-1 text-sm text-gray-600">{errorCarga}</p>
            <button
              type="button"
              onClick={cargar}
              className="mt-4 rounded-xl bg-generico px-4 py-2 text-sm font-semibold text-white hover:bg-generico-hover"
            >
              Reintentar
            </button>
          </div>
        ) : cargando ? (
          <div className="grid gap-4 md:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`${i ? "hidden md:block" : ""} h-[26rem] animate-pulse rounded-3xl bg-gray-100`} />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <Columna
              paso={1}
              titulo="Generales"
              total={visibles.length}
              ayuda="El grupo más grande. Su tipo (entrada, salida o ambos) lo heredan sus conceptos."
              visibleEnMovil={vistaMovil === 0}
              onAgregar={() => setModal({ nivel: "general" })}
              etiquetaAgregar="Nuevo"
              vacio={
                !visibles.length &&
                (hayFiltros ? (
                  <Vacio titulo="Nada coincide con los filtros" texto="Prueba con otra búsqueda o quita los filtros." />
                ) : (
                  <Vacio
                    titulo="Todavía no hay Generales"
                    texto="Empieza por el primer nivel: por ejemplo Renta, Ventas o Nómina."
                    accion="Crear el primer General"
                    onAccion={() => setModal({ nivel: "general" })}
                  />
                ))
              }
            >
              {visibles.map((g) => (
                <Elemento
                  key={g.id}
                  nombre={g.name}
                  seleccionado={g.id === general?.id}
                  onElegir={() => elegirGeneral(g.id)}
                  insignia={<InsigniaTipo tipo={g.type} />}
                  detalle={plural(g.conceptos.length, "concepto", "conceptos")}
                  aviso={faltaEnGeneral(g)}
                  completo={g.completo}
                  bloqueado={g.locked}
                  {...acciones("general", g)}
                />
              ))}
            </Columna>

            <Columna
              paso={2}
              titulo="Conceptos"
              total={general ? general.conceptos.length : undefined}
              ayuda={general ? `Dentro de «${general.name}».` : "Lo que agrupa dentro de un General."}
              visibleEnMovil={vistaMovil === 1}
              onVolver={() => setVistaMovil(0)}
              volverA="Generales"
              onAgregar={general ? () => setModal({ nivel: "concepto" }) : undefined}
              etiquetaAgregar="Nuevo"
              vacio={
                !general ? (
                  <Vacio titulo="Elige un General" texto="Sus conceptos aparecen aquí." />
                ) : (
                  // filtrarArbol nunca vacía los conceptos de un General que los tiene:
                  // si aquí no hay, es que de verdad le faltan.
                  !general.conceptos.length && (
                    <Vacio
                      aviso
                      titulo="Este General todavía no tiene conceptos"
                      texto="Así no se puede usar. Agrega al menos un Concepto y después su Subconcepto."
                      accion="Agregar Concepto"
                      onAccion={() => setModal({ nivel: "concepto" })}
                    />
                  )
                )
              }
            >
              {general?.conceptos.map((c) => (
                <Elemento
                  key={c.id}
                  nombre={c.name}
                  seleccionado={c.id === concepto?.id}
                  onElegir={() => elegirConcepto(c.id)}
                  detalle={plural(c.subconceptos.length, "subconcepto", "subconceptos")}
                  aviso={faltaEnConcepto(c)}
                  completo={c.completo}
                  bloqueado={c.locked}
                  {...acciones("concepto", c)}
                />
              ))}
            </Columna>

            <Columna
              paso={3}
              titulo="Subconceptos"
              total={concepto ? concepto.subconceptos.length : undefined}
              ayuda={
                concepto
                  ? `Dentro de «${general.name} › ${concepto.name}». Cada uno es una cuenta completa.`
                  : "El último nivel: cada uno es una cuenta lista para usarse."
              }
              visibleEnMovil={vistaMovil === 2}
              onVolver={() => setVistaMovil(1)}
              volverA="Conceptos"
              onAgregar={concepto && puedeSubconceptos ? () => setModal({ nivel: "subconcepto" }) : undefined}
              etiquetaAgregar="Nuevo"
              vacio={
                !concepto ? (
                  <Vacio
                    titulo={general ? "Elige un Concepto" : "Elige un General y un Concepto"}
                    texto="Sus subconceptos aparecen aquí."
                  />
                ) : (
                  !concepto.subconceptos.length && (
                    <Vacio
                      aviso
                      titulo="Este Concepto todavía no tiene subconceptos"
                      texto="Falta el último nivel para que la cuenta se pueda usar."
                      accion={puedeSubconceptos ? "Agregar Subconcepto" : undefined}
                      onAccion={() => setModal({ nivel: "subconcepto" })}
                    />
                  )
                )
              }
            >
              {concepto?.subconceptos.map((s) => (
                <Elemento
                  key={s.id}
                  nombre={s.name}
                  seleccionado={s.id === subconcepto?.id}
                  onElegir={() => elegirSubconcepto(s.id)}
                  completo
                  conHijos={false}
                  bloqueado={s.locked}
                  {...acciones("subconcepto", s, puedeSubconceptos)}
                />
              ))}
            </Columna>
          </div>
        )}
      </div>

      {/* Los formularios de siempre, con el nivel de arriba ya elegido */}
      <GeneralModal
        isOpen={modal?.nivel === "general"}
        onClose={() => setModal(null)}
        type={tipo === "todos" ? "entrada" : tipo}
        initialData={modal?.nivel === "general" ? modal.item || null : null}
        onSuccess={(r) => alGuardar("general", r, !modal?.item)}
      />
      <ConceptModal
        isOpen={modal?.nivel === "concepto"}
        onClose={() => setModal(null)}
        generals={catalogos.generales}
        defaultGeneralId={general?.id || ""}
        initialData={modal?.nivel === "concepto" ? modal.item || null : null}
        onSuccess={(r) => alGuardar("concepto", r, !modal?.item)}
      />
      <SubconceptModal
        isOpen={modal?.nivel === "subconcepto"}
        onClose={() => setModal(null)}
        concepts={catalogos.conceptos}
        generals={catalogos.generales}
        defaultConceptId={concepto?.id || ""}
        initialData={modal?.nivel === "subconcepto" ? modal.item || null : null}
        onSuccess={(r) => alGuardar("subconcepto", r, !modal?.item)}
      />

      <ConfirmDialog
        isOpen={!!borrar}
        type="confirm"
        title={`Eliminar ${borrar?.nivel === "general" ? "General" : borrar?.nivel === "concepto" ? "Concepto" : "Subconcepto"}`}
        message={`¿Seguro que quieres eliminar «${borrar?.item?.name}»? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        onConfirm={confirmarBorrar}
        onClose={() => setBorrar(null)}
      />
      <ConfirmDialog
        isOpen={!!errorDialog}
        type="error"
        title="No se puede eliminar"
        message={errorDialog || ""}
        onClose={() => setErrorDialog(null)}
      />
    </AdminLayout>
  );
}
