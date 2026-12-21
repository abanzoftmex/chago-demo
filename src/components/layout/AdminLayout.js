import { useState, useEffect } from "react";
import { DM_Sans } from "next/font/google";
import { useRouter } from "next/router";
import { useAuth } from "../../context/AuthContextMultiTenant";
import Sidebar from "./Sidebar";
import Header from "./Header";
import BarraSuperior from "./disenoNuevo/BarraSuperior";
import { useDisenoNuevo } from "../../lib/hooks/useDisenoNuevo";
import { atributosDiseno } from "../../lib/diseno";

// Tipografía del diseño nuevo. Sin precarga: un negocio con el diseño apagado
// nunca la descarga (solo se usa con el flag encendido).
const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

const AdminLayout = ({ children, title = "Dashboard", breadcrumbs = [] }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const { user, loading } = useAuth();
  const disenoNuevo = useDisenoNuevo();
  const router = useRouter();

  // Check if mobile
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) {
        setSidebarOpen(false);
      }
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // La familia del diseño nuevo se expone en <html> para que también la usen
  // diálogos, avisos y menús que se pintan fuera del layout (en <body>).
  useEffect(() => {
    if (!disenoNuevo) return;
    const raiz = document.documentElement;
    raiz.style.setProperty("--font-dn-sans", dmSans.style.fontFamily);
    return () => raiz.style.removeProperty("--font-dn-sans");
  }, [disenoNuevo]);

  // Redirect if not authenticated
  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  // Diseño nuevo («Hoy primero»): barra superior con pestañas en lugar de
  // Sidebar + Header. Apagado, se pinta el árbol de siempre, sin cambios.
  if (disenoNuevo) {
    return (
      <div className="admin-layout flex h-screen flex-col bg-gray-50" {...atributosDiseno(true)}>
        <BarraSuperior breadcrumbs={breadcrumbs} />
        {/* `relative`: lo posicionado sin contenedor propio (los textos `sr-only`)
            se ubica aquí y no en la página, que si no crece y Safari la desplaza
            entera, dejando un hueco bajo el contenido. */}
        <main className="relative flex-1 overflow-x-hidden overflow-y-auto bg-gray-50">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-layout flex h-screen bg-gray-50" {...atributosDiseno(disenoNuevo)}>
      {/* Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        collapsed={sidebarCollapsed}
        onClose={() => setSidebarOpen(false)}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        isMobile={isMobile}
      />

      {/* Mobile overlay */}
      {sidebarOpen && isMobile && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header
          title={title}
          breadcrumbs={breadcrumbs}
          onMenuClick={() => setSidebarOpen(!sidebarOpen)}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          sidebarCollapsed={sidebarCollapsed}
          isMobile={isMobile}
        />

        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 p-4">
          <div className="px-0">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
