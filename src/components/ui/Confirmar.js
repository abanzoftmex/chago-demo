import { createContext, useCallback, useContext, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";

/**
 * confirm() y alert() con el diálogo de la app (ConfirmDialog) en lugar del aviso
 * gris del navegador. Se monta una vez en _app.js; en cualquier componente:
 *
 *   const { confirmar, avisar } = useConfirmar();
 *   if (!(await confirmar({ titulo: "Eliminar…", mensaje: "…" }))) return;
 *   await avisar({ titulo: "No se pudo eliminar", mensaje: err.message });
 *
 * confirmar → Promise<boolean> (true solo si acepta; cerrar o Esc es false).
 * avisar    → Promise<void>, al cerrar. tipo: "error" (por defecto) o "info".
 */

const ConfirmarContext = createContext(null);

export function ConfirmarProvider({ children }) {
  const [dialogo, setDialogo] = useState(null);
  const resolver = useRef(null);

  const abrir = useCallback(
    (opciones) =>
      new Promise((resolve) => {
        // Si había uno abierto, se da por cancelado.
        resolver.current?.(false);
        resolver.current = resolve;
        setDialogo(opciones);
      }),
    []
  );

  const cerrar = useCallback((resultado) => {
    resolver.current?.(resultado);
    resolver.current = null;
    setDialogo(null);
  }, []);

  const confirmar = useCallback(
    ({ titulo, mensaje, confirmar: etiqueta = "Eliminar", cancelar = "Cancelar", tono = "peligro" }) =>
      abrir({ type: "confirm", title: titulo, message: mensaje, confirmLabel: etiqueta, cancelLabel: cancelar, tono }),
    [abrir]
  );

  const avisar = useCallback(
    ({ titulo, mensaje, tipo = "error" }) => abrir({ type: tipo, title: titulo, message: mensaje }).then(() => undefined),
    [abrir]
  );

  return (
    <ConfirmarContext.Provider value={{ confirmar, avisar }}>
      {children}
      <ConfirmDialog
        isOpen={!!dialogo}
        {...(dialogo || {})}
        onConfirm={() => cerrar(true)}
        onClose={() => cerrar(false)}
      />
    </ConfirmarContext.Provider>
  );
}

export function useConfirmar() {
  const valor = useContext(ConfirmarContext);
  if (!valor) throw new Error("useConfirmar necesita <ConfirmarProvider> (pages/_app.js)");
  return valor;
}
