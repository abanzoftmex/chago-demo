/**
 * Diseño nuevo · Mi perfil · «Negocio».
 *
 * El administrador (rol `admin` del negocio) puede cambiar el nombre; los demás lo
 * ven, con la nota de quién puede cambiarlo. Guardar llama a `renombrarNegocio`
 * del contexto: valida (lib/nombreNegocio.js), guarda, actualiza la barra superior
 * y el menú de negocios al momento y deja constancia en Registros de actividad.
 */

import { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { useAuth } from "../../../context/AuthContextMultiTenant";
import { useToast } from "../../ui/Toast";
import { BotonPrincipal, BotonSecundario } from "../../layout/disenoNuevo/EncabezadoPagina";
import {
  LARGO_MAXIMO_NOMBRE,
  limpiarNombreNegocio,
  puedeRenombrarNegocio,
  validarNombreNegocio,
} from "../../../lib/nombreNegocio";

export default function TarjetaNegocio() {
  const { tenantInfo, userRole, renombrarNegocio } = useAuth();
  const toast = useToast();
  const actual = tenantInfo?.nombreEmpresa || "";
  const [nombre, setNombre] = useState(actual);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Si el nombre cambia fuera de aquí (otro negocio, recarga), el campo lo sigue.
  useEffect(() => {
    setNombre(actual);
    setError("");
  }, [actual]);

  if (!tenantInfo?.id) return null;
  const puedeEditar = puedeRenombrarNegocio(userRole);
  const cambio = limpiarNombreNegocio(nombre) !== actual;

  const guardar = async (e) => {
    e.preventDefault();
    const validacion = validarNombreNegocio(nombre);
    if (!validacion.ok) {
      setError(validacion.error);
      return;
    }
    setGuardando(true);
    const resultado = await renombrarNegocio(validacion.nombre);
    setGuardando(false);
    if (!resultado.ok) {
      setError(resultado.error);
      toast.error(resultado.error);
      return;
    }
    setNombre(resultado.nombre);
    setError("");
    toast.success("Nombre del negocio actualizado");
  };

  return (
    <section className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-generico-suave text-generico-texto" aria-hidden="true">
          <Building2 className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold text-gray-900">Negocio</h2>
          <p className="text-sm text-gray-600">Así aparece en la barra de arriba, en los correos y en los reportes.</p>
        </div>
      </div>

      {puedeEditar ? (
        <form onSubmit={guardar} className="mt-5 space-y-3" noValidate>
          <label htmlFor="nombre-negocio" className="block text-sm font-medium text-gray-700">
            Nombre del negocio
          </label>
          <input
            id="nombre-negocio"
            type="text"
            value={nombre}
            maxLength={LARGO_MAXIMO_NOMBRE + 20}
            onChange={(e) => {
              setNombre(e.target.value);
              if (error) setError("");
            }}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? "nombre-negocio-error" : "nombre-negocio-ayuda"}
            className={`form-input w-full rounded-xl border px-3.5 py-2.5 text-[15px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-ring ${
              error ? "border-red-300" : "border-gray-300"
            }`}
          />
          {error ? (
            <p id="nombre-negocio-error" className="text-sm text-red-700">
              {error}
            </p>
          ) : (
            <p id="nombre-negocio-ayuda" className="text-xs text-gray-500">
              Solo los administradores pueden cambiarlo. El cambio lo ve todo el equipo.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            {cambio && (
              <BotonSecundario
                onClick={() => {
                  setNombre(actual);
                  setError("");
                }}
                disabled={guardando}
              >
                Cancelar
              </BotonSecundario>
            )}
            <BotonPrincipal type="submit" disabled={guardando || !cambio}>
              {guardando ? "Guardando…" : "Guardar nombre"}
            </BotonPrincipal>
          </div>
        </form>
      ) : (
        <div className="mt-5">
          <p className="text-sm text-gray-600">Nombre del negocio</p>
          <p className="mt-0.5 text-[15px] font-semibold text-gray-900">{actual || "Sin nombre"}</p>
          <p className="mt-2 text-xs text-gray-500">Solo un administrador del negocio puede cambiarlo.</p>
        </div>
      )}
    </section>
  );
}
