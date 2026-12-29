import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/router";
import AdminLayout from "../../../components/layout/AdminLayout";
import SubconceptModal from "../../../components/forms/SubconceptModal";
import { subconceptService } from "../../../lib/services/subconceptService";
import { conceptService } from "../../../lib/services/conceptService";
import { generalService } from "../../../lib/services/generalService";
import { useAuth } from "../..//..//context/AuthContextMultiTenant";
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import {
  PencilIcon,
  TrashIcon,
  ArrowUpOnSquareIcon,
  PlusIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline';
import IconoPagina from "../../../components/layout/disenoNuevo/IconoPagina";

// Red de seguridad: si una consulta a Firestore se cuelga (típico en Safari con
// WebChannel), garantiza que la promesa se resuelva/rechace y no quede el spinner
// infinito. Rechaza a los `ms` milisegundos si `promise` no terminó antes.
function withTimeout(promise, ms, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

export default function SubconceptosPage() {
  const { user, userRole, loading: authLoading, tenantInfo } = useAuth();
  const router = useRouter();
  
  // Memoize tenantId to prevent unnecessary re-renders
  const tenantId = useMemo(() => tenantInfo?.id, [tenantInfo?.id]);

  const [subconcepts, setSubconcepts] = useState([]);
  const [concepts, setConcepts] = useState([]);
  const [generals, setGenerals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [editingSubconcept, setEditingSubconcept] = useState(null);
  const [filterConcept, setFilterConcept] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, item: null });
  const [errorDialog, setErrorDialog] = useState({ open: false, message: '' });

  const ITEMS_PER_PAGE = 20;

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }

    if (user) {
      loadData();
    }
  }, [user, authLoading, router, tenantId]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // El negocio aún no carga: el efecto vuelve a llamar cuando llegue su id
      if (!tenantId) {
        setLoading(false);
        return;
      }

      // Load both subconcepts and concepts (con timeout de seguridad para Safari)
      const [subconceptsData, conceptsData, generalsData] = await withTimeout(
        Promise.all([
          subconceptService.getAll(tenantId),
          conceptService.getAll(tenantId),
          generalService.getAll(tenantId),
        ]),
        20000,
        "La carga de subconceptos tardó demasiado. Verifica tu conexión e intenta de nuevo."
      );

      setSubconcepts(subconceptsData);
      setConcepts(conceptsData);
      setGenerals(generalsData);
    } catch (err) {
      setError(err.message);
      console.error("Error loading data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubconcept = () => {
    setEditingSubconcept(null);
    setIsModalOpen(true);
  };

  const handleEditSubconcept = (subconcept) => {
    setEditingSubconcept(subconcept);
    setIsModalOpen(true);
  };

  const handleDeleteSubconcept = (subconcept) => {
    setDeleteDialog({ open: true, item: subconcept });
  };

  const confirmDeleteSubconcept = async () => {
    const subconcept = deleteDialog.item;
    setDeleteDialog({ open: false, item: null });
    try {
      if (!tenantId) throw new Error('No tenant ID available');
      await subconceptService.delete(subconcept.id, tenantId, { role: userRole });
      await loadData();
    } catch (error) {
      setErrorDialog({ open: true, message: error.message });
    }
  };

  const handleModalSuccess = async (subconceptData) => {
    await loadData(); // Reload the list
  };

  const filteredSubconcepts = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return subconcepts.filter((subconcept) => {
      const matchesConceptFilter =
        filterConcept === "all" || subconcept.conceptId === filterConcept;
      const matchesSearch = (subconcept.name || "").toLowerCase().includes(term);
      return matchesConceptFilter && matchesSearch;
    });
  }, [subconcepts, filterConcept, searchTerm]);

  const totalPages = Math.ceil(filteredSubconcepts.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const paginatedSubconcepts = filteredSubconcepts.slice(startIndex, endIndex);

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  const breadcrumbs = [
    { name: "Dashboard", href: "/admin/dashboard" },
    { name: "Catálogos" },
    { name: "Subconceptos" },
  ];

  if (authLoading) {
    return (
      <AdminLayout title="Subconceptos" breadcrumbs={breadcrumbs}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Gestión de Subconceptos" breadcrumbs={breadcrumbs}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900"><IconoPagina className="mr-3" />Subconceptos</h1>
            <p className="mt-1 text-sm text-gray-600">
              Gestiona los subconceptos para categorización detallada
            </p>
          </div>
          <div className="mt-4 sm:mt-0 flex space-x-3">


            <button
              onClick={handleCreateSubconcept}
              className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500"
            >
               <PlusIcon className="h-5 w-5 mr-1.5" />
              Nuevo Subconcepto
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white p-4 rounded-lg shadow">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
            <div className="flex space-x-4">
              <div>
                <label
                  htmlFor="filterConcept"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Filtrar por concepto
                </label>
                <select
                  id="filterConcept"
                  value={filterConcept}
                  onChange={(e) => { setFilterConcept(e.target.value); setCurrentPage(1); }}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-orange-500 focus:border-blue-500"
                >
                  <option value="all">Todos los conceptos</option>
                  {concepts.map((concept) => (
                    <option key={concept.id} value={concept.id}>
                      {concept.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            
            <div className="flex-1 max-w-md">
              <label
                htmlFor="search"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Buscar
              </label>
              <input
                type="text"
                id="search"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                placeholder="Buscar subconceptos..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-orange-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          </div>
        ) : error ? (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-center">
              <div className="text-red-600 mb-4">
                <svg
                  className="mx-auto h-12 w-12"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Error al cargar subconceptos
              </h3>
              <p className="text-gray-600 mb-4">{error}</p>
              <button
                onClick={loadData}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-orange-700"
              >
                Reintentar
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white shadow rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Nombre
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      General
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Concepto
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Tipo
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Fecha de Creación
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredSubconcepts.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="px-6 py-12 text-center">
                        <div className="text-gray-500">
                          <svg
                            className="mx-auto h-12 w-12 mb-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          <p className="text-lg font-medium mb-2">
                            No hay subconceptos
                          </p>
                          <p className="text-sm">
                            {searchTerm || filterConcept !== "all"
                              ? "No se encontraron subconceptos con los filtros aplicados"
                              : "Comienza creando tu primer subconcepto"}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedSubconcepts.map((subconcept) => {
                      const concept = concepts.find(c => c.id === subconcept.conceptId);
                      const general = concept ? generals.find(g => g.id === concept.generalId) : null;
                      
                      // Debug: mostrar información de relaciones
                      if (!concept) {
                        console.warn('⚠️ Subconcepto sin concepto encontrado:', {
                          subconceptId: subconcept.id,
                          subconceptName: subconcept.name,
                          conceptId: subconcept.conceptId
                        });
                      }
                      
                      return (
                        <tr key={subconcept.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                              {subconcept.name}
                              {subconcept.locked && (
                                <LockClosedIcon
                                  className="h-3.5 w-3.5 text-gray-400"
                                  title="Pertenece a la integración con punto de venta"
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-600">
                              {general ? general.name : 'N/A'}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-900">
                              {concept ? concept.name : 'Sin asignar'}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {concept ? (
                              <span
                                className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                  concept.type === "entrada"
                                    ? "bg-green-100 text-green-800"
                                    : concept.type === "salida"
                                    ? "bg-red-100 text-red-800"
                                    : "bg-purple-100 text-purple-800"
                                }`}
                              >
                                {concept.type === "entrada" 
                                  ? "Entrada" 
                                  : concept.type === "salida" 
                                  ? "Salida" 
                                  : "Ambos"}
                              </span>
                            ) : (
                              <span className="text-sm text-gray-400">N/A</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {subconcept.createdAt?.toDate
                              ? subconcept.createdAt
                                  .toDate()
                                  .toLocaleDateString("es-ES")
                              : "N/A"}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex items-center justify-end space-x-2">
                              <button data-ui="accion-fila"
                                onClick={() => handleEditSubconcept(subconcept)}
                                className="bg-orange-100 hover:bg-orange-200 text-orange-600 hover:text-orange-800 py-1.5 px-2.5 rounded-md transition-colors flex items-center"
                                title="Editar subconcepto"
                                cursor="pointer"
                              >
                                <PencilIcon className="h-4 w-4" />
                              </button>
                              {userRole !== 'contador' && userRole !== 'director_general' && (
                                <button data-ui="accion-fila-peligro"
                                  onClick={() => !subconcept.locked && handleDeleteSubconcept(subconcept)}
                                  disabled={subconcept.locked}
                                  className={
                                    subconcept.locked
                                      ? "bg-gray-100 text-gray-300 py-1.5 px-2.5 rounded-md flex items-center cursor-not-allowed"
                                      : "bg-orange-100 hover:bg-orange-200 text-orange-600 hover:text-orange-800 py-1.5 px-2.5 rounded-md transition-colors flex items-center"
                                  }
                                  title={subconcept.locked ? "No se puede eliminar: pertenece a la integración con punto de venta" : "Eliminar subconcepto"}
                                  cursor="pointer"
                                >
                                  <TrashIcon className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-3 border-t border-gray-200 flex items-center justify-between">
              <p className="text-sm text-gray-700">
                Mostrando <span className="font-medium">{filteredSubconcepts.length === 0 ? 0 : startIndex + 1}</span> a <span className="font-medium">{Math.min(endIndex, filteredSubconcepts.length)}</span> de <span className="font-medium">{filteredSubconcepts.length}</span> resultados
              </p>
              {totalPages > 1 && (
                <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                  <button onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1} className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                    if (page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1) {
                      return (<button key={page} onClick={() => handlePageChange(page)} className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${page === currentPage ? 'z-10 bg-orange-50 border-orange-500 text-orange-700' : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'}`}>{page}</button>);
                    } else if (page === currentPage - 2 || page === currentPage + 2) {
                      return (<span key={page} className="relative inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-700">...</span>);
                    }
                    return null;
                  })}
                  <button onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === totalPages} className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
                  </button>
                </nav>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal */}
      <SubconceptModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleModalSuccess}
        initialData={editingSubconcept}
        concepts={concepts}
        generals={generals}
      />

      <ConfirmDialog
        isOpen={deleteDialog.open}
        type="confirm"
        title="Eliminar Subconcepto"
        message={`¿Estás seguro de que deseas eliminar el subconcepto "${deleteDialog.item?.name}"? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        onConfirm={confirmDeleteSubconcept}
        onClose={() => setDeleteDialog({ open: false, item: null })}
      />

      <ConfirmDialog
        isOpen={errorDialog.open}
        type="error"
        title="No se puede eliminar"
        message={errorDialog.message}
        onClose={() => setErrorDialog({ open: false, message: '' })}
      />
    </AdminLayout>
  );
}
