import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../../../components/layout/AdminLayout';
import ProviderForm from '../../../components/forms/ProviderForm';
import ProviderCsvImportModal from '../../../components/admin/ProviderCsvImportModal';
import { providerService } from '../../../lib/services/providerService';
import { useToast } from '../../../components/ui/Toast';
import { useAuth } from '../../../context/AuthContextMultiTenant';
import { 
  PlusIcon, 
  MagnifyingGlassIcon,
  PencilIcon,
  TrashIcon,
  EyeIcon,
  ArrowUpOnSquareIcon
} from '@heroicons/react/24/outline';
import IconoPagina from "../../../components/layout/disenoNuevo/IconoPagina";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import { useDisenoNuevo } from "../../../lib/hooks/useDisenoNuevo";

// Importar/Exportar está centralizado en "Gestión de Catálogos".
// Se oculta el botón aquí para no duplicar el flujo (poner en true para reactivarlo).
const SHOW_CATALOG_IMPORT = false;

const Proveedores = () => {
  const [providers, setProviders] = useState([]);
  const [filteredProviders, setFilteredProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showProviderForm, setShowProviderForm] = useState(false);
  const [editingProvider, setEditingProvider] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  
  const { success, error } = useToast();
  const { user, userRole, tenantInfo } = useAuth();
  const disenoNuevo = useDisenoNuevo();
  const tenantId = useMemo(() => tenantInfo?.id, [tenantInfo?.id]);
  const itemsPerPage = 10;

  // Load providers
  useEffect(() => {
    if (tenantId) {
      loadProviders();
    }
  }, [tenantId]);

  // Filter providers based on search term
  useEffect(() => {
    if (!searchTerm.trim()) {
      setFilteredProviders(providers);
    } else {
      const searchLower = searchTerm.toLowerCase();
      const filtered = providers.filter(provider => 
        (provider.name || "").toLowerCase().includes(searchLower) ||
        (provider.rfc && provider.rfc.toLowerCase().includes(searchLower)) ||
        (provider.phone && provider.phone.includes(searchTerm)) ||
        (provider.address && provider.address.toLowerCase().includes(searchLower))
      );
      setFilteredProviders(filtered);
    }
    setCurrentPage(1); // Reset to first page when searching
  }, [searchTerm, providers]);

  const loadProviders = async () => {
    try {
      setLoading(true);
      
      if (!tenantId) {
        setLoading(false);
        return;
      }
      
      const data = await providerService.getAll(tenantId);
      setProviders(data);
      setFilteredProviders(data);
    } catch (err) {
      error('Error al cargar los proveedores');
      console.error('Error loading providers:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedProvider) return;
    
    try {
      setDeleting(true);
      
      if (!tenantId) {
        throw new Error('No tenant ID available');
      }
      
      // Pass the user with the role property that matches what the service expects
      await providerService.delete(selectedProvider.id, tenantId, { role: user?.userRole });
      success('Proveedor eliminado exitosamente');
      setShowDeleteModal(false);
      setSelectedProvider(null);
      loadProviders();
    } catch (err) {
      error(err.message || 'Error al eliminar el proveedor');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateProvider = () => {
    setEditingProvider(null);
    setShowProviderForm(true);
  };

  const handleEditProvider = (provider) => {
    setEditingProvider(provider);
    setShowProviderForm(true);
  };

  const handleProviderFormSubmit = (savedProvider) => {
    setShowProviderForm(false);
    setEditingProvider(null);
    loadProviders();
  };

  const handleProviderFormCancel = () => {
    setShowProviderForm(false);
    setEditingProvider(null);
  };

  const handleCsvImportSuccess = () => {
    loadProviders();
  };

  // Pagination logic
  const totalPages = Math.ceil(filteredProviders.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentProviders = filteredProviders.slice(startIndex, endIndex);

  const goToPage = (page) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  if (loading) {
    return (
      <AdminLayout 
        title="Catálogo de Proveedores" 
        breadcrumbs={[
          { name: 'Dashboard', href: '/admin/dashboard' },
          { name: 'Catálogos' },
          { name: 'Proveedores' }
        ]}
      >
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </AdminLayout>
    );
  }

  // Buscador y tabla: los mismos en los dos diseños; cambia cómo se acomodan.
  const campoBusqueda = (
    <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                id="buscar-proveedor"
                placeholder="Buscar por nombre, RFC, teléfono o dirección..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-border rounded-md bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
  );

  const tablaProveedores = (
    <>
        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Nombre
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  RFC
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Teléfono
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden md:table-cell">
                  Dirección
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="bg-background divide-y divide-border">
              {currentProviders.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-12 text-center">
                    <div className="text-muted-foreground">
                      {searchTerm ? 'No se encontraron proveedores que coincidan con la búsqueda' : 'No hay proveedores registrados'}
                    </div>
                    {!searchTerm && (
                      <button
                        onClick={handleCreateProvider}
                        className="mt-2 text-primary hover:text-primary/80"
                      >
                        Crear el primer proveedor
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                currentProviders.map((provider) => (
                  <tr key={provider.id} className="hover:bg-muted/50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-foreground">
                        {provider.name}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-foreground">
                        {provider.rfc || 'No especificado'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-foreground">
                        {provider.phone || 'No especificado'}
                      </div>
                    </td>
                    <td className="px-6 py-4 hidden md:table-cell">
                      <div className="text-sm text-foreground max-w-xs truncate">
                        {provider.address || 'No especificada'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end space-x-2">
                        <button data-ui="accion-fila"
                          onClick={() => {
                            setSelectedProvider(provider);
                            setShowDetailModal(true);
                          }}
                            className="bg-red-100 hover:bg-red-200 text-red-600 hover:text-red-800 py-1.5 px-2.5 rounded-md transition-colors"
                            title="Ver detalles"
                            cursor="pointer"
                        >
                          <EyeIcon className="h-4 w-4" />
                        </button>
                        <button data-ui="accion-fila"
                          onClick={() => handleEditProvider(provider)}
                            className="bg-red-100 hover:bg-red-200 text-red-600 hover:text-red-800 py-1.5 px-2.5 rounded-md transition-colors flex items-center"
                            title="Editar ingreso"
                            cursor="pointer"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        {userRole !== 'contador' && (
                          <button data-ui="accion-fila-peligro"
                            onClick={() => {
                              setSelectedProvider(provider);
                              setShowDeleteModal(true);
                            }}
                              className="bg-red-100 hover:bg-red-200 text-red-600 hover:text-red-800 py-1.5 px-2.5 rounded-md transition-colors"
                              title="Eliminar proveedor"
                              cursor="pointer"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-6 py-3 border-t border-border">
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">
                Mostrando {startIndex + 1} a {Math.min(endIndex, filteredProviders.length)} de {filteredProviders.length} resultados
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => goToPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-border rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted"
                >
                  Anterior
                </button>
                
                {/* Page numbers */}
                <div className="flex items-center space-x-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }
                    
                    return (
                      <button
                        key={pageNum}
                        onClick={() => goToPage(pageNum)}
                        className={`px-3 py-1 text-sm border rounded-md ${
                          currentPage === pageNum
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'border-border hover:bg-muted'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                
                <button
                  onClick={() => goToPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1 text-sm border border-border rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted"
                >
                  Siguiente
                </button>
              </div>
            </div>
          </div>
        )}
    </>
  );

  const breadcrumbs = [
    { name: 'Dashboard', href: '/admin/dashboard' },
    { name: 'Catálogos' },
    { name: 'Proveedores' }
  ];

  const cerrarBorrar = () => {
    setShowDeleteModal(false);
    setSelectedProvider(null);
  };

  // Detalle, formulario y carga CSV: iguales en los dos diseños.
  const detalleYFormularios = (
    <>
      {/* Detail Modal */}
      {showDetailModal && selectedProvider && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50">
          <div className="bg-background rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-medium text-foreground">
                Detalles del Proveedor
              </h3>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedProvider(null);
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-6">
              {/* Basic Information */}
              <div>
                <h4 className="text-sm font-medium text-foreground mb-3">Información Básica</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-muted-foreground">Nombre</label>
                    <p className="text-sm text-foreground">{selectedProvider.name}</p>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">RFC</label>
                    <p className="text-sm text-foreground">{selectedProvider.rfc || 'No especificado'}</p>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Teléfono</label>
                    <p className="text-sm text-foreground">{selectedProvider.phone || 'No especificado'}</p>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-xs text-muted-foreground">Dirección</label>
                    <p className="text-sm text-foreground">{selectedProvider.address || 'No especificada'}</p>
                  </div>
                </div>
              </div>

              {/* Contacts */}
              {selectedProvider.contacts && selectedProvider.contacts.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-3">Contactos</h4>
                  <div className="space-y-3">
                    {selectedProvider.contacts.map((contact, index) => (
                      <div key={index} className="border border-border rounded-md p-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <div>
                            <label className="text-xs text-muted-foreground">Nombre</label>
                            <p className="text-sm text-foreground">{contact.name}</p>
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">Email</label>
                            <p className="text-sm text-foreground">{contact.email || 'N/A'}</p>
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">Teléfono</label>
                            <p className="text-sm text-foreground">{contact.phone || 'N/A'}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bank Accounts */}
              {selectedProvider.bankAccounts && selectedProvider.bankAccounts.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-3">Cuentas Bancarias</h4>
                  <div className="space-y-3">
                    {selectedProvider.bankAccounts.map((account, index) => (
                      <div key={index} className="border border-border rounded-md p-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <div>
                            <label className="text-xs text-muted-foreground">Banco</label>
                            <p className="text-sm text-foreground">{account.bank}</p>
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">Número de Cuenta</label>
                            <p className="text-sm text-foreground">{account.accountNumber || 'N/A'}</p>
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">CLABE</label>
                            <p className="text-sm text-foreground">{account.clabe || 'N/A'}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Provider Form Modal */}
      <ProviderForm
        provider={editingProvider}
        isOpen={showProviderForm}
        onSubmit={handleProviderFormSubmit}
        onCancel={handleProviderFormCancel}
      />

      {/* CSV Import Modal */}
      <ProviderCsvImportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        onSuccess={handleCsvImportSuccess}
      />
    </>
  );

  // Diseño nuevo: como las demás listas de Catálogos (Generales, Conceptos…):
  // título con su acción, buscador en su tarjeta y el listado debajo.
  if (disenoNuevo) {
    return (
      <AdminLayout title="Proveedores" breadcrumbs={breadcrumbs}>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900"><IconoPagina className="mr-3" />Proveedores</h1>
              <p className="mt-1 text-sm text-gray-600">
                Gestiona los proveedores de tus salidas · {filteredProviders.length} proveedor{filteredProviders.length !== 1 ? 'es' : ''}
              </p>
            </div>
            <div className="mt-4 sm:mt-0 flex space-x-3">
              <button
                onClick={handleCreateProvider}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
              >
                <PlusIcon className="h-5 w-5 mr-1.5" />
                Nuevo Proveedor
              </button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-lg shadow">
            <label htmlFor="buscar-proveedor" className="block text-sm font-medium text-gray-700 mb-1">
              Buscar
            </label>
            {campoBusqueda}
          </div>

          <div data-ui="fondo-blanco" className="bg-white shadow rounded-lg overflow-hidden">
            {tablaProveedores}
          </div>
        </div>

        <ConfirmDialog
          isOpen={showDeleteModal}
          type="confirm"
          title="Eliminar proveedor"
          message={`¿Seguro que quieres eliminar el proveedor «${selectedProvider?.name || ""}»? Esta acción no se puede deshacer.`}
          confirmLabel={deleting ? "Eliminando..." : "Eliminar"}
          onConfirm={handleDelete}
          onClose={() => !deleting && cerrarBorrar()}
        />
        {detalleYFormularios}
      </AdminLayout>
    );
  }

  return (
    <AdminLayout 
      title="Catálogo de Proveedores" 
      breadcrumbs={[
        { name: 'Dashboard', href: '/admin/dashboard' },
        { name: 'Catálogos' },
        { name: 'Proveedores' }
      ]}
    >
      <div className="bg-background rounded-lg border border-border">
        {/* Header */}
        <div className="p-6 border-b border-border">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-foreground">
                <IconoPagina className="mr-3" />
                Gestión de Proveedores
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {filteredProviders.length} proveedor{filteredProviders.length !== 1 ? 'es' : ''} encontrado{filteredProviders.length !== 1 ? 's' : ''}
              </p>
            </div>
            
            <div className="flex space-x-3">
              {SHOW_CATALOG_IMPORT && (
                <button
                  onClick={() => setIsCsvModalOpen(true)}
                  className="inline-flex items-center px-4 py-2 border border-red-300 rounded-md shadow-sm text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                >
                  <ArrowUpOnSquareIcon className="h-5 w-5 mr-1.5" />
                  Importar CSV
                </button>
              )}
              <button
                onClick={handleCreateProvider}
                className="inline-flex items-center px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
              >
                <PlusIcon className="h-4 w-4 mr-1.5" />
                Nuevo Proveedor
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="mt-4">{campoBusqueda}</div>
        </div>

        {tablaProveedores}
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50">
          <div className="bg-background rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium text-foreground mb-4">
              Confirmar eliminación
            </h3>
            <p className="text-muted-foreground mb-6">
              ¿Estás seguro de que deseas eliminar el proveedor: {selectedProvider?.name}? 
              Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setSelectedProvider(null);
                }}
                disabled={deleting}
                className="px-4 py-2 text-sm border border-border rounded-md hover:bg-muted disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {detalleYFormularios}
    </AdminLayout>
  );
};

export default Proveedores;