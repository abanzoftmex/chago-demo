import AdminLayout from "../../components/layout/AdminLayout";
import FinancialChatbot from "../../components/dashboard/FinancialChatbotV2";
import RoleProtectedRoute from "../../components/auth/RoleProtectedRoute";
import { useDisenoNuevo } from "../../lib/hooks/useDisenoNuevo";

const AnalisisIA = () => {
  const titulo = useDisenoNuevo() ? "Análisis IA" : "Chatbot Financiero IA";
  return (
    <RoleProtectedRoute allowedRoles={["admin", "viewer"]}>
      <AdminLayout
        title={titulo}
        breadcrumbs={[
          { name: "Dashboard", href: "/admin/dashboard" },
          { name: titulo },
        ]}
      >





        {/* Financial Chatbot Component */}
        <FinancialChatbot />



      </AdminLayout>
    </RoleProtectedRoute>
  );
};

export default AnalisisIA;
