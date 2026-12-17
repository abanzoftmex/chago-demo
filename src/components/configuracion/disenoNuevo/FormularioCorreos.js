/**
 * Diseño nuevo · Correos de notificación. Solo presentación: la carga y el
 * guardado viven en la página, que elige entre esta vista y la de siempre.
 */

import EncabezadoPagina, { BotonPrincipal } from "../../layout/disenoNuevo/EncabezadoPagina";
import { correosDudosos, separarCorreos } from "../../../lib/correos";

function Campo({ id, titulo, descripcion, ejemplo, valor, onCambio }) {
  const total = separarCorreos(valor).length;
  const dudosos = correosDudosos(valor);
  return (
    <div className="grid gap-x-10 gap-y-3 py-6 md:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        <label htmlFor={id} className="font-semibold text-gray-900">{titulo}</label>
        <p className="mt-1 text-sm text-gray-600">{descripcion}</p>
      </div>
      <div>
        <textarea
          id={id}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          rows={3}
          placeholder={ejemplo}
          aria-describedby={`${id}-ayuda`}
          className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-base text-gray-900 placeholder:text-gray-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
        />
        <div id={`${id}-ayuda`} className="mt-1.5 text-[13px]" aria-live="polite">
          {dudosos.length > 0 ? (
            <p className="break-words text-amber-800">Revisa si está bien escrito: {dudosos.join(", ")}</p>
          ) : (
            <p className="text-gray-600">
              {total === 0
                ? "Sin correos: no se envía este aviso."
                : `${total} ${total === 1 ? "correo recibirá" : "correos recibirán"} este aviso.`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FormularioCorreos({
  cargando,
  guardando,
  administrador,
  onAdministrador,
  contador,
  onContador,
  onGuardar,
}) {
  return (
    <div className="max-w-5xl space-y-6">
      <EncabezadoPagina
        titulo="Correos de notificación"
        descripcion="Escribe uno o varios correos, separados por coma o uno por línea"
      />
      {cargando ? (
        <div className="flex h-40 items-center justify-center rounded-2xl border border-gray-200 bg-white" role="status">
          <div className="size-8 animate-spin rounded-full border-b-2 border-primary motion-reduce:animate-none" />
          <span className="sr-only">Cargando correos</span>
        </div>
      ) : (
        <form onSubmit={onGuardar} className="rounded-2xl border border-gray-200 bg-white px-4 sm:px-6">
          <div className="divide-y divide-gray-200">
            <Campo
              id="correos-administrador"
              titulo="Administrador"
              descripcion="Se les avisa cada vez que se registra un pago."
              ejemplo="admin@dominio.com"
              valor={administrador}
              onCambio={onAdministrador}
            />
            <Campo
              id="correos-contador"
              titulo="Contador"
              descripcion="Se les avisa cada vez que se captura una salida."
              ejemplo="contador@dominio.com"
              valor={contador}
              onCambio={onContador}
            />
          </div>
          <div className="flex justify-end border-t border-gray-200 py-4">
            <BotonPrincipal type="submit" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar correos"}
            </BotonPrincipal>
          </div>
        </form>
      )}
    </div>
  );
}
