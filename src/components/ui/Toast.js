import {
  useState,
  useEffect,
  createContext,
  useContext,
  useCallback,
  useMemo,
} from "react";
import { 
  CheckCircleIcon, 
  ExclamationTriangleIcon, 
  InformationCircleIcon,
  XCircleIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';

// Dos contextos a propósito. `useToast` solo entrega las funciones, que nunca
// cambian: si trajera también la lista, cada aviso que aparece o se va cambiaría el
// `toast` de los efectos que lo llevan en sus dependencias y los volvería a ejecutar
// (en Editar transacción eso recargaba el formulario y borraba lo escrito).
const ToastContext = createContext();
const ToastListContext = createContext([]);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

// Toast Provider
export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = "info", duration = 5000) => {
      const id = Date.now() + Math.random();
      const toast = { id, message, type, duration };

      setToasts((prev) => [...prev, toast]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }

      return id;
    },
    [removeToast]
  );

  const success = useCallback(
    (message, duration) => addToast(message, "success", duration),
    [addToast]
  );
  const error = useCallback(
    (message, duration) => addToast(message, "error", duration),
    [addToast]
  );
  const warning = useCallback(
    (message, duration) => addToast(message, "warning", duration),
    [addToast]
  );
  const info = useCallback(
    (message, duration) => addToast(message, "info", duration),
    [addToast]
  );

  const value = useMemo(
    () => ({
      addToast,
      removeToast,
      success,
      error,
      warning,
      info,
    }),
    [addToast, removeToast, success, error, warning, info]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastListContext.Provider value={toasts}>
        <Toast />
      </ToastListContext.Provider>
    </ToastContext.Provider>
  );
};

// Icon/estilo por tipo (a nivel de módulo: los usan tanto el modo global como el controlado)
const getToastIcon = (type) => {
  switch (type) {
    case 'success':
      return <CheckCircleIcon className="h-5 w-5 text-green-500" />;
    case 'error':
      return <XCircleIcon className="h-5 w-5 text-red-500" />;
    case 'warning':
      return <ExclamationTriangleIcon className="h-5 w-5 text-yellow-500" />;
    default:
      return <InformationCircleIcon className="h-5 w-5 text-blue-500" />;
  }
};

const getToastStyles = (type) => {
  const baseStyles = "border-l-4 bg-background shadow-lg";

  switch (type) {
    case 'success':
      return `${baseStyles} border-green-500`;
    case 'error':
      return `${baseStyles} border-red-500`;
    case 'warning':
      return `${baseStyles} border-yellow-500`;
    default:
      return `${baseStyles} border-blue-500`;
  }
};

// Toast Component
// - Sin props: renderiza la pila global desde el contexto (una sola vez en la app).
// - Con `message`: modo controlado, muestra un único toast (pantallas con estado local propio).
const Toast = ({ message = null, type = 'info', onClose } = {}) => {
  const context = useContext(ToastContext);
  const toasts = useContext(ToastListContext);

  // Modo controlado (props): un solo toast
  if (message) {
    return (
      <div className="fixed bottom-4 right-4 z-50 space-y-2">
        <ToastItem
          toast={{ id: 'controlled', message, type }}
          onRemove={() => onClose && onClose()}
          getIcon={getToastIcon}
          getStyles={getToastStyles}
        />
      </div>
    );
  }

  // Modo global (contexto)
  if (!context) return null;
  const { removeToast } = context;
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 space-y-2">
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onRemove={removeToast}
          getIcon={getToastIcon}
          getStyles={getToastStyles}
        />
      ))}
    </div>
  );
};

// Individual Toast Item
const ToastItem = ({ toast, onRemove, getIcon, getStyles }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    // Trigger entrance animation
    const timer = setTimeout(() => setIsVisible(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const handleRemove = () => {
    setIsLeaving(true);
    setTimeout(() => onRemove(toast.id), 300);
  };

  return (
    <div
      className={`
        transform transition-all duration-300 ease-in-out max-w-sm w-full
        ${isVisible && !isLeaving 
          ? 'translate-x-0 opacity-100' 
          : 'translate-x-full opacity-0'
        }
      `}
    >
      <div className={`${getStyles(toast.type)} rounded-md p-4`}>
        <div className="flex items-start">
          <div className="flex-shrink-0">
            {getIcon(toast.type)}
          </div>
          <div className="ml-3 flex-1">
            <p className="text-sm text-foreground">
              {toast.message}
            </p>
          </div>
          <div className="ml-4 flex-shrink-0">
            <button
              onClick={handleRemove}
              className="inline-flex text-muted-foreground hover:text-foreground"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Toast;