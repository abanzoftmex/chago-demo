import { useEffect, useRef } from "react";
import { XMarkIcon, TrashIcon, ExclamationTriangleIcon, InformationCircleIcon } from "@heroicons/react/24/outline";

/**
 * Reusable dialog for delete confirmations and error/info messages.
 * Sustituye a los confirm()/alert() del navegador (ver también ui/Confirmar.js,
 * que lo abre desde cualquier parte con una promesa).
 *
 * Props:
 *  isOpen       – boolean
 *  type         – 'confirm' | 'error' | 'info'  (default: 'confirm')
 *  tono         – solo con type 'confirm': 'peligro' (eliminar, por defecto) o
 *                 'aviso' (desactivar, deshabilitar…: algo que se puede revertir)
 *  title        – string
 *  message      – string (respeta los saltos de línea)
 *  confirmLabel – string (default: 'Eliminar')
 *  cancelLabel  – string (default: 'Cancelar')
 *  onConfirm    – function called when user clicks the confirm button
 *  onClose      – function called on cancel / close / ok / Esc
 */
export default function ConfirmDialog({
  isOpen,
  type = "confirm",
  tono = "peligro",
  title,
  message,
  confirmLabel = "Eliminar",
  cancelLabel = "Cancelar",
  onConfirm,
  onClose,
}) {
  const principalRef = useRef(null);
  const cerrarRef = useRef(onClose);
  cerrarRef.current = onClose;

  // Esc cierra; el foco arranca en el botón principal (Enter lo acepta). Solo al
  // abrir: onClose suele ser una función nueva en cada render y no debe re-enfocar.
  useEffect(() => {
    if (!isOpen) return;
    principalRef.current?.focus();
    const alTeclear = (e) => {
      if (e.key === "Escape") cerrarRef.current?.();
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [isOpen]);

  if (!isOpen) return null;

  const isConfirm = type === "confirm";
  const isError = type === "error";
  const esAviso = isConfirm && tono === "aviso";

  const iconBg = isError
    ? "bg-red-100"
    : esAviso
    ? "bg-amber-100"
    : isConfirm
    ? "bg-orange-100"
    : "bg-blue-100";

  const Icon = isError || esAviso
    ? ExclamationTriangleIcon
    : isConfirm
    ? TrashIcon
    : InformationCircleIcon;

  const iconColor = isError
    ? "text-red-600"
    : esAviso
    ? "text-amber-600"
    : isConfirm
    ? "text-orange-600"
    : "text-blue-600";

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="presentation">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        role={isConfirm ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="confirm-dialog-titulo"
        aria-describedby="confirm-dialog-mensaje"
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute top-3 right-3 p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>

        {/* Body */}
        <div className="px-6 pt-8 pb-6 flex flex-col items-center text-center">
          {/* Icon circle */}
          <div className={`flex items-center justify-center w-14 h-14 rounded-full mb-4 ${iconBg}`}>
            <Icon className={`h-7 w-7 ${iconColor}`} />
          </div>

          <h3 id="confirm-dialog-titulo" className="text-lg font-bold text-gray-900 mb-2">
            {title}
          </h3>
          <p id="confirm-dialog-mensaje" className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">
            {message}
          </p>
        </div>

        {/* Footer */}
        <div className={`px-6 py-4 bg-gray-50 border-t border-gray-100 flex gap-3 ${isConfirm ? "justify-end" : "justify-center"}`}>
          {isConfirm && (
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              {cancelLabel}
            </button>
          )}
          <button
            ref={principalRef}
            onClick={isConfirm ? onConfirm : onClose}
            className={
              esAviso
                ? "px-4 py-2 text-sm font-medium text-white bg-gray-900 hover:bg-gray-800 rounded-lg transition-colors"
                : isConfirm
                ? "px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                : isError
                ? "px-6 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                : "px-6 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            }
          >
            {isConfirm ? confirmLabel : "Aceptar"}
          </button>
        </div>
      </div>
    </div>
  );
}
