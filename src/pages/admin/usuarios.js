import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../../context/AuthContextMultiTenant";
import AdminLayout from "../../components/layout/AdminLayout";
import ProtectedRoute from "../../components/auth/ProtectedRoute";
import CreateUserModal from "../../components/admin/CreateUserModal";
import RolePermissionsModal from "../../components/admin/RolePermissionsModal";
import UserList from "../../components/admin/UserList";

import { PlusIcon, AdjustmentsHorizontalIcon } from "@heroicons/react/24/outline";
import Toast from "../../components/ui/Toast";
import IconoPagina from "../../components/layout/disenoNuevo/IconoPagina";
import { useDisenoNuevo } from "../../lib/hooks/useDisenoNuevo";
import { ESTADOS_USUARIO, ROLES_USUARIO, filtrarUsuarios } from "../../lib/filtroUsuarios";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";

const UsersPage = () => {
  const { user, userRole, tenantInfo, TENANT_ROLES, loading: authLoading, tenantLoading } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [toast, setToast] = useState(null);
  // Buscador (diseño nuevo): con muchos usuarios, encontrar a uno a ojo no escala.
  const disenoNuevo = useDisenoNuevo();
  const [busqueda, setBusqueda] = useState({ texto: "", rol: "todos", estado: "todos" });
  const usuariosVisibles = useMemo(
    () => (disenoNuevo ? filtrarUsuarios(users, busqueda) : users),
    [disenoNuevo, users, busqueda]
  );
  const hayBusqueda = busqueda.texto.trim() !== "" || busqueda.rol !== "todos" || busqueda.estado !== "todos";
  const cambiarBusqueda = (campo) => (e) => setBusqueda((b) => ({ ...b, [campo]: e.target.value }));

  console.log("🎨 RENDER - authLoading:", authLoading);
  console.log("🎨 RENDER - tenantLoading:", tenantLoading);
  console.log("🎨 RENDER - tenantInfo:", tenantInfo);
  console.log("🎨 RENDER - user:", user?.email);

  const loadUsers = async () => {
    setLoading(true);
    try {
      console.log("🔍 loadUsers - tenantInfo:", tenantInfo);
      console.log("🔍 loadUsers - tenantId:", tenantInfo?.id);
      console.log("🔍 loadUsers - user:", user);
      
      if (!tenantInfo?.id) {
        console.error("❌ No hay tenant asignado");
        throw new Error("No hay tenant asignado");
      }
      
      console.log(`📋 Cargando usuarios del tenant: ${tenantInfo.id}`);
      // Al servidor: desde aquí solo se puede leer el propio documento de
      // `/users`, y esta pantalla necesita el perfil de todos los miembros.
      // El token dice quién pregunta; la ruta comprueba que pertenezca al
      // tenant antes de devolver nada.
      const token = await user.getIdToken();
      const response = await fetch(`/api/admin/tenant-users?tenantId=${encodeURIComponent(tenantInfo.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      console.log("📊 Resultado tenant-users:", result);
      
      if (result.success) {
        console.log(`✅ Usuarios cargados: ${result.users.length}`);
        setUsers(result.users);
      } else {
        console.error("❌ Error en getTenantUsers:", result.error);
        setToast({
          type: "error",
          message: "Error cargando usuarios: " + result.error,
        });
      }
    } catch (error) {
      console.error("❌ Error en loadUsers:", error);
      setToast({
        type: "error",
        message: "Error cargando usuarios: " + error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditUser = (userData) => {
    setEditingUser(userData);
  };

  const handleUserUpdated = () => {
    loadUsers();
    setShowCreateModal(false);
    setEditingUser(null);
    setToast({
      type: "success",
      message: editingUser ? "Usuario actualizado exitosamente" : "Usuario creado exitosamente",
    });
  };

  // useEffect - Siempre se ejecuta, lógica condicional dentro
  useEffect(() => {
    // Solo cargar si no está cargando auth/tenant y hay tenantInfo
    if (authLoading || tenantLoading || !tenantInfo?.id || !TENANT_ROLES) {
      console.log("🔄 useEffect - Skip: loading o sin tenant");
      return;
    }
    
    // Verificar si es admin
    const isAdmin = tenantInfo?.role === TENANT_ROLES.ADMIN;
    console.log("🔄 useEffect - isAdmin:", isAdmin, "role:", tenantInfo?.role);
    
    if (isAdmin) {
      console.log(`✅ Es admin, llamando loadUsers()`);
      loadUsers();
    } else {
      console.log(`❌ No es admin, skip loadUsers`);
      setLoading(false);
    }
  }, [authLoading, tenantLoading, tenantInfo?.id, tenantInfo?.role, TENANT_ROLES]);
  
  // Early returns DESPUÉS de todos los hooks
  if (authLoading || tenantLoading) {
    return (
      <AdminLayout>
        <div className="text-center py-8">
          <p className="text-gray-600">Cargando información del tenant...</p>
        </div>
      </AdminLayout>
    );
  }
  
  // Verificar que tenga tenant asignado (solo después de que termine de cargar)
  if (!tenantInfo?.id) {
    return (
      <AdminLayout>
        <div className="text-center py-8">
          <p className="text-red-600">No tienes acceso a un tenant. Contacta al administrador.</p>
          <p className="text-sm text-gray-500 mt-2">User: {user?.email}</p>
          <p className="text-sm text-gray-500">TenantInfo: {JSON.stringify(tenantInfo)}</p>
        </div>
      </AdminLayout>
    );
  }
  
  // Check if user can manage users
  const canManageUsers = TENANT_ROLES && tenantInfo?.role === TENANT_ROLES.ADMIN;




  // Función temporal para diagnosticar y solucionar problemas de permisos
  const fixPermissions = async () => {
    if (!user) {
      setToast({
        type: "error",
        message: "No hay usuario autenticado",
      });
      return;
    }

    try {
      console.log("=== INTENTANDO CORREGIR PERMISOS ===");
      console.log("Usuario:", user.email, "UID:", user.uid);

      // Importar las funciones necesarias
      const { setUserRole, reloadRolePermissions } = require("../../lib/services/roleService");

      // Primero, intentar recargar permisos del rol actual si existe
      if (userRole) {
        console.log("Intentando recargar permisos del rol actual:", userRole);
        await reloadRolePermissions(userRole);
      }

      // Otorgar rol de administrador
      console.log("Otorgando rol de administrador...");
      const result = await setUserRole(user.uid, "administrativo", {
        displayName: user.displayName || user.email,
        email: user.email
      });

      console.log("Resultado de setUserRole:", result);

      if (result.success) {
        // Recargar permisos del rol administrativo
        await reloadRolePermissions("administrativo");

        setToast({
          type: "success",
          message: "Permisos de administrador otorgados correctamente. Recargando...",
        });

        // Recargar la página para aplicar los cambios
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        setToast({
          type: "error",
          message: "Error al otorgar permisos: " + result.error,
        });
      }
    } catch (error) {
      console.error("Error en fixPermissions:", error);
      setToast({
        type: "error",
        message: "Error al otorgar permisos: " + error.message,
      });
    }
  };

  // If user doesn't have permission to manage users, show access denied
  if (!canManageUsers) {
    return (
      <ProtectedRoute>
        <AdminLayout>
          <div className="min-h-screen flex items-center justify-center">
            <div className="text-center max-w-md mx-auto p-6 bg-white rounded-lg shadow-lg">
              <h1 className="text-2xl font-bold text-gray-900 mb-4">
                Acceso Denegado
              </h1>
              <p className="text-gray-600 mb-6">
                No tienes permisos para gestionar usuarios.
              </p>

              <div className="space-y-4">
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                  <h3 className="text-sm font-medium text-green-900 mb-2">✅ Estado del Sistema:</h3>
                  <p className="text-xs text-green-700">
                    <strong>Usuario:</strong> {user?.email || 'No definido'}<br/>
                    <strong>Rol:</strong> {userRole || 'No definido'}<br/>
                    <strong>Permisos de gestión:</strong> {canManageUsers ? '✅ Habilitados' : '❌ Deshabilitados'}
                  </p>
                  <p className="text-xs text-green-600 mt-2">
                    El sistema de permisos está funcionando correctamente.
                  </p>
                </div>

                <button
                  onClick={fixPermissions}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                >
                  Otorgar Permisos de Administrador
                </button>

                <button
                  onClick={() => window.location.reload()}
                  className="w-full px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors"
                >
                  Recargar Página
                </button>
              </div>
            </div>
          </div>
        </AdminLayout>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AdminLayout>
        <div data-ui="contenedor-pagina" className="py-6">
          <div data-ui="contenedor-pagina" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="md:flex md:items-center md:justify-between">
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:text-3xl sm:truncate">
                  <IconoPagina className="mr-3" />
                  Gestión de Usuarios
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  Administra los usuarios del sistema y sus roles
                </p>
              </div>
              <div className="mt-4 flex md:mt-0 md:ml-4 space-x-3">

                <button
                  onClick={() => setShowPermissionsModal(true)}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
                >
                  <AdjustmentsHorizontalIcon className="-ml-1 mr-2 h-5 w-5" />
                  Gestionar Permisos
                </button>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
                >
                  <PlusIcon className="-ml-1 mr-2 h-5 w-5" />
                  Crear Usuario
                </button>
              </div>
            </div>

            {disenoNuevo && !loading && (
              <div className="mt-6 bg-white p-4 rounded-lg shadow">
                <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                  <div>
                    <label htmlFor="buscar-usuario" className="block text-sm font-medium text-gray-700 mb-1">
                      Buscar
                    </label>
                    <div className="relative">
                      <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id="buscar-usuario"
                        type="search"
                        value={busqueda.texto}
                        onChange={cambiarBusqueda("texto")}
                        placeholder="Nombre o correo..."
                        className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-red-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="filtro-rol" className="block text-sm font-medium text-gray-700 mb-1">
                      Rol
                    </label>
                    <select
                      id="filtro-rol"
                      value={busqueda.rol}
                      onChange={cambiarBusqueda("rol")}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-red-500 focus:border-blue-500"
                    >
                      {ROLES_USUARIO.map((r) => (
                        <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="filtro-estado" className="block text-sm font-medium text-gray-700 mb-1">
                      Estado
                    </label>
                    <select
                      id="filtro-estado"
                      value={busqueda.estado}
                      onChange={cambiarBusqueda("estado")}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-red-500 focus:border-blue-500"
                    >
                      {ESTADOS_USUARIO.map((e) => (
                        <option key={e.valor} value={e.valor}>{e.etiqueta}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="mt-3 text-sm text-gray-600" aria-live="polite">
                  {hayBusqueda
                    ? `${usuariosVisibles.length} de ${users.length} usuarios`
                    : `${users.length} ${users.length === 1 ? "usuario" : "usuarios"}`}
                  {hayBusqueda && (
                    <button
                      type="button"
                      onClick={() => setBusqueda({ texto: "", rol: "todos", estado: "todos" })}
                      className="ml-3 font-medium text-gray-700 underline-offset-2 hover:text-gray-900 hover:underline"
                    >
                      Quitar filtros
                    </button>
                  )}
                </p>
              </div>
            )}

            <div className={disenoNuevo ? "mt-6" : "mt-8"}>
              {loading ? (
                <div className="text-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
                  <p className="mt-4 text-sm text-gray-600">
                    Cargando usuarios...
                  </p>
                </div>
              ) : disenoNuevo && usuariosVisibles.length === 0 ? (
                <div className="bg-white shadow rounded-lg px-6 py-12 text-center">
                  <p className="text-base font-medium text-gray-900">Ningún usuario coincide con la búsqueda</p>
                  <p className="mt-1 text-sm text-gray-600">Prueba con otro nombre o correo, o quita los filtros.</p>
                </div>
              ) : (
                <UserList
                  users={usuariosVisibles}
                  currentUserId={user?.uid}
                  onUserUpdated={handleUserUpdated}
                  onEditUser={handleEditUser}
                />
              )}
            </div>
          </div>
        </div>

        {/* Create/Edit User Modal */}
        {(showCreateModal || editingUser) && (
          <CreateUserModal
            editingUser={editingUser}
            onClose={() => {
              setShowCreateModal(false);
              setEditingUser(null);
            }}
            onUserCreated={handleUserUpdated}
          />
        )}

        {/* Role Permissions Modal */}
        {showPermissionsModal && (
          <RolePermissionsModal
            onClose={() => setShowPermissionsModal(false)}
          />
        )}

        {/* Toast Notifications */}
        {toast && (
          <Toast
            type={toast.type}
            message={toast.message}
            onClose={() => setToast(null)}
          />
        )}
      </AdminLayout>
    </ProtectedRoute>
  );
};

export default UsersPage;
