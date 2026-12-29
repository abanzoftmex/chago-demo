import { useState } from "react";
import { useAuth } from "../../context/AuthContextMultiTenant";
import {
  TrashIcon,
  UserIcon,
  PencilIcon,
} from "@heroicons/react/24/outline";
import { aFecha } from "../../lib/fechaFirestore";
import { useConfirmar } from "../ui/Confirmar";

const UserList = ({ users, currentUserId, onUserUpdated, onEditUser }) => {
  const { user, tenantInfo, TENANT_ROLES } = useAuth();
  const { confirmar, avisar } = useConfirmar();
  const [loading, setLoading] = useState({});
  
  // Fallback para TENANT_ROLES en caso de que no esté definido
  const safeRoles = TENANT_ROLES || {
    ADMIN: "admin",
    CONTADOR: "contador",
    VIEWER: "viewer"
  };

  const getRoleDisplayName = (role) => {
    switch (role) {
      case safeRoles.ADMIN:
        return "Administrador";
      case safeRoles.CONTADOR:
        return "Contador";
      case safeRoles.VIEWER:
        return "Visualizador";
      default:
        return "Sin rol";
    }
  };

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case safeRoles.ADMIN:
        return "bg-blue-100 text-blue-800";
      case safeRoles.CONTADOR:
        return "bg-green-100 text-green-800";
      case safeRoles.VIEWER:
        return "bg-yellow-100 text-yellow-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const handleUserAction = async (userId, action) => {
    setLoading((prev) => ({ ...prev, [userId]: true }));

    try {
      const token = await user.getIdToken();
      const url = "/api/admin/manage-user";
      const method = action === "delete" ? "DELETE" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          action,
          currentUserToken: token,
          tenantId: tenantInfo?.id,
        }),
      });

      if (response.ok) {
        onUserUpdated();
      } else {
        const data = await response.json();
        avisar({ titulo: "No se pudo completar la acción", mensaje: data.message || "Error procesando la solicitud." });
      }
    } catch (error) {
      avisar({ titulo: "Error de conexión", mensaje: "No se pudo contactar al servidor. Revisa tu conexión e inténtalo de nuevo." });
    } finally {
      setLoading((prev) => ({ ...prev, [userId]: false }));
    }
  };

  const confirmAction = async (userId, action, userName) => {
    const textos = {
      delete: { titulo: "Eliminar usuario", verbo: "eliminar", boton: "Eliminar", tono: "peligro", nota: " Esta acción no se puede deshacer." },
      disable: { titulo: "Deshabilitar usuario", verbo: "deshabilitar", boton: "Deshabilitar", tono: "aviso", nota: " No podrá entrar hasta que lo vuelvas a habilitar." },
      enable: { titulo: "Habilitar usuario", verbo: "habilitar", boton: "Habilitar", tono: "aviso", nota: "" },
    };
    const t = textos[action];
    const seguro = await confirmar({
      titulo: t.titulo,
      mensaje: `¿Seguro que quieres ${t.verbo} a ${userName}?${t.nota}`,
      confirmar: t.boton,
      tono: t.tono,
    });
    if (seguro) handleUserAction(userId, action);
  };

  return (
    <div className="bg-white shadow overflow-hidden sm:rounded-md">
      <ul className="divide-y divide-gray-200">
        {users.map((userData) => (
          <li key={userData.id}>
            <div className="px-4 py-4 sm:px-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <UserIcon className="h-10 w-10 text-gray-400" />
                  </div>
                  <div className="ml-4">
                    <div className="flex items-center">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {userData.displayName || userData.email}
                      </p>
                      {userData.id === currentUserId && (
                        <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          Tú
                        </span>
                      )}
                      {userData.vinculadoAqui && (
                        <span
                          className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800"
                          title="Una persona de Abanzoft con acceso a este negocio. No se edita ni se elimina desde aquí."
                        >
                          Acceso compartido
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center text-sm text-gray-500">
                      <p className="truncate">{userData.email}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-4">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeColor(
                      userData.tenantRole || userData.role
                    )}`}
                  >
                    {getRoleDisplayName(userData.tenantRole || userData.role)}
                  </span>

                  <div className="flex items-center space-x-2">
                    {userData.isActive !== false ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Activo
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        Inactivo
                      </span>
                    )}
                  </div>

                  {userData.vinculadoAqui && (
                    <span className="text-xs text-gray-500 whitespace-nowrap">
                      Lo administra Abanzoft
                    </span>
                  )}

                  {!userData.vinculadoAqui && (userData.id !== currentUserId || tenantInfo?.role === safeRoles.ADMIN) && (
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => onEditUser(userData)}
                        className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                        title="Editar usuario"
                      >
                        <PencilIcon className="h-5 w-5" />
                      </button>

                      {/* Habilitar/deshabilitar actúa sobre la cuenta de Firebase, que es la misma en
                          todos los negocios de la persona: si entra a más de uno, no se decide aquí. */}
                      {!userData.cuentaCompartida && (
                      <div className="flex items-center space-x-1">
                        <button
                          onClick={() =>
                            confirmAction(
                              userData.id,
                              userData.isActive !== false ? "disable" : "enable",
                              userData.displayName || userData.email
                            )
                          }
                          disabled={loading[userData.id]}
                          className="relative inline-flex items-center cursor-pointer"
                          title={userData.isActive !== false ? "Deshabilitar usuario (no podrá acceder)" : "Habilitar usuario (podrá acceder nuevamente)"}
                        >
                          <div
                            className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out ${
                              userData.isActive !== false
                                ? "bg-blue-600"
                                : "bg-gray-200"
                            } ${
                              loading[userData.id] ? "opacity-50" : ""
                            }`}
                          >
                            <div
                              className={`absolute left-0.5 top-0.5 w-5 h-5 bg-white rounded-full shadow transform transition-transform duration-200 ${
                                userData.isActive !== false
                                  ? "translate-x-5"
                                  : "translate-x-0"
                              }`}
                            />
                          </div>
                          {loading[userData.id] && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div className="animate-spin h-4 w-4 border-2 border-blue-600 rounded-full border-t-transparent"></div>
                            </div>
                          )}
                        </button>
                        <span className="text-xs text-gray-500 whitespace-nowrap">
                          {userData.isActive !== false ? "Desactivar" : "Activar"}
                        </span>
                      </div>
                      )}

                      <button
                        onClick={() =>
                          confirmAction(
                            userData.id,
                            "delete",
                            userData.displayName || userData.email
                          )
                        }
                        disabled={loading[userData.id]}
                        className="text-red-600 hover:text-red-700 disabled:opacity-50"
                        title="Eliminar usuario"
                      >
                        <TrashIcon className="h-5 w-5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {aFecha(userData.createdAt) && (
                <div className="mt-2 text-xs text-gray-500">
                  Creado: {aFecha(userData.createdAt).toLocaleDateString()}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {users.length === 0 && (
        <div className="text-center py-12">
          <UserIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">
            No hay usuarios
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Comienza creando un nuevo usuario.
          </p>
        </div>
      )}
    </div>
  );
};

export default UserList;
