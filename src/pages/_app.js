import "@/styles/globals.css";
import "react-datepicker/dist/react-datepicker.css";
import "@/styles/diseno-nuevo.css";
import { AuthProvider } from "../context/AuthContextMultiTenant";
import { ToastProvider } from "../components/ui/Toast";
import { ConfirmarProvider } from "../components/ui/Confirmar";
import ErrorBoundary from "../components/ErrorBoundary";
import AvisoVersionNueva from "../components/AvisoVersionNueva";

export default function App({ Component, pageProps }) {

  return (
    // Por fuera de los providers: si AuthProvider o ToastProvider revientan al
    // montar, la frontera sigue siendo capaz de pintar la pantalla de error.
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          {/* confirmar() / avisar(): diálogos de la app en lugar de confirm()/alert() */}
          <ConfirmarProvider>
            <Component {...pageProps} />
          </ConfirmarProvider>
        </ToastProvider>
      </AuthProvider>
      <AvisoVersionNueva />
    </ErrorBoundary>
  );
}
