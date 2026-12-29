import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/router";
import AdminLayout from "../../../components/layout/AdminLayout";
import TransactionForm from "../../../components/forms/TransactionForm";
import TransactionCsvImportModal from "../../../components/forms/TransactionCsvImportModal";
import ProtectedRoute from "../../../components/auth/ProtectedRoute";
import AdvancedDateSelector from "../../../components/dashboard/AdvancedDateSelector";
import { useDisenoNuevo } from "../../../lib/hooks/useDisenoNuevo";
import EncabezadoPagina, { BotonPrincipal, BotonSecundario } from "../../../components/layout/disenoNuevo/EncabezadoPagina";
import { Download, Plus, Upload } from "lucide-react";
import { useAuth } from "../../../context/AuthContextMultiTenant";
import { useToast } from "../../../components/ui/Toast";
import { transactionService } from "../../../lib/services/transactionService";
import { conceptService } from "../../../lib/services/conceptService";
import { providerService } from "../../../lib/services/providerService";
import { generalService } from "../../../lib/services/generalService";
import { subconceptService } from "../../../lib/services/subconceptService";
import { paymentService, sumActivePayments } from "../../../lib/services/paymentService";
import {
  formatDateIsoLocal,
  parseTransactionCsvDate,
} from "../../../lib/transactions/transactionCsvDate";
import {
  splitCsvLine,
  rowsToCsvString,
  triggerDownloadBlob,
  catalogByNameMap,
} from "../../../lib/catalogs/catalogosHelpers";
import ConceptHierarchyStacked from "../../../components/transactions/ConceptHierarchyStacked";
import EstadoPago, { ContadoresEstado } from "../../../components/transacciones/disenoNuevo/EstadoPago";
import {
  PlusIcon,
  ArrowTrendingDownIcon,
  PencilIcon,
  ClipboardIcon,
  EyeIcon,
  ArrowPathIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
} from "@heroicons/react/24/outline";
import { useConfirmar } from "../../../components/ui/Confirmar";

const ITEMS_PER_PAGE = 20;

const SALIDA_CSV_HEADERS = [
  "Fecha",
  "General",
  "Concepto",
  "Subconcepto",
  "Proveedor",
  "Descripción",
  "Monto",
  "Estado",
  "Notas",
];

const VALID_SALIDA_STATUSES = ["pendiente", "parcial", "pagado"];

const STATUS_SORT_ORDER = { pendiente: 1, parcial: 2, pagado: 3 };

const mxnCurrency = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

function formatCurrencyMx(amount) {
  return mxnCurrency.format(amount);
}

const SolicitudesPago = () => {
  const router = useRouter();
  const { tenantInfo, TENANT_ROLES } = useAuth();
  const disenoNuevo = useDisenoNuevo();
  const [showForm, setShowForm] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [concepts, setConcepts] = useState([]);
  const [providers, setProviders] = useState([]);
  const [generals, setGenerals] = useState([]);
  const [subconcepts, setSubconcepts] = useState([]);
  const [paymentsMap, setPaymentsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  // Diseño nuevo: los contadores de estado filtran la tabla ("todos" = sin filtro).
  // Apagado nunca cambia, así que la lista es la de siempre.
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentPage, setCurrentPage] = useState(1);
  const [showImportModal, setShowImportModal] = useState(false);
  const { error: notifyError, success: notifySuccess } = useToast();
  const { confirmar } = useConfirmar();

  // Check permissions based on user role in tenant
  const canManageTransactions = TENANT_ROLES && (tenantInfo?.role === TENANT_ROLES.ADMIN || tenantInfo?.role === TENANT_ROLES.CONTADOR);
  const canDeleteTransactions = TENANT_ROLES && tenantInfo?.role === TENANT_ROLES.ADMIN;

  const tenantId = useMemo(() => tenantInfo?.id, [tenantInfo?.id]);

  const generalById = useMemo(() => {
    const m = new Map();
    for (const g of generals) m.set(g.id, g);
    return m;
  }, [generals]);

  const conceptById = useMemo(() => {
    const m = new Map();
    for (const c of concepts) m.set(c.id, c);
    return m;
  }, [concepts]);

  const subconceptById = useMemo(() => {
    const m = new Map();
    for (const s of subconcepts) m.set(s.id, s);
    return m;
  }, [subconcepts]);

  const providerById = useMemo(() => {
    const m = new Map();
    for (const p of providers) m.set(p.id, p);
    return m;
  }, [providers]);

  const generalByName = useMemo(
    () => catalogByNameMap(generals),
    [generals]
  );
  const conceptByName = useMemo(
    () => catalogByNameMap(concepts),
    [concepts]
  );
  const subconceptByName = useMemo(
    () => catalogByNameMap(subconcepts),
    [subconcepts]
  );
  const providerByName = useMemo(
    () => catalogByNameMap(providers),
    [providers]
  );

  const currentMonthName = useMemo(() => {
    const monthName = currentDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return monthName.charAt(0).toUpperCase() + monthName.slice(1);
  }, [currentDate]);

  const loadTransactions = useCallback(async () => {
    try {
      setLoading(true);

      // Check if we have tenant ID
      if (!tenantId) {
        setLoading(false);
        return;
      }

      // Get first and last day of the selected month
      const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0, 23, 59, 59);

      // includeVoided: estas listas SÍ muestran las anuladas, tachadas y con su
      // etiqueta, para que quien acaba de anular vea que funcionó. Los reportes
      // y los totales no las piden, así que no suman en ningún lado.
      const transactionQuery = {
        includeVoided: true,
        type: "salida", 
        limit: 1000, // Aumentamos el límite para traer más datos y paginar en el frontend
        startDate: startOfMonth,
        endDate: endOfMonth
      };

      const [transactionsData, conceptsData, providersData, generalsData, subconceptsData] = await Promise.all(
        [
          transactionService.getAll(transactionQuery, tenantId),
          conceptService.getAll(tenantId),
          providerService.getAll(tenantId),
          generalService.getAll(tenantId),
          subconceptService.getAll(tenantId),
        ]
      );
      
      setTransactions(transactionsData);
      setConcepts(conceptsData);
      setProviders(providersData);
      setGenerals(generalsData);
      setSubconcepts(subconceptsData);

      // El mapa de pagos es solo un respaldo: la transacción ya guarda
      // `balance` y `totalPaid`, y getRemainingAmount/getPaidAmount los
      // prefieren. Así que se piden pagos únicamente de las que no los tienen
      // —registros anteriores a esos campos— y en bloques, no con una consulta
      // por transacción: con el mes lleno eran cientos de peticiones a la vez.
      const sinTotales = transactionsData.filter(
        (t) => t.balance == null || t.totalPaid == null
      );
      setPaymentsMap(
        sinTotales.length > 0
          ? await paymentService.getByTransactions(
              sinTotales.map((t) => t.id),
              tenantId
            )
          : {}
      );
    } catch (error) {
      console.error("Error loading transactions:", error);
      notifyError("Error al cargar las transacciones");
    } finally {
      setLoading(false);
    }
  }, [notifyError, currentDate, tenantId]);

  useEffect(() => {
    if (tenantId) {
      loadTransactions();
    }
  }, [loadTransactions, tenantId]);

  const handleDateChange = (newDate) => {
    setCurrentDate(newDate);
    setCurrentPage(1); // Reset to first page when date changes
  };

  const handleTransactionSuccess = (transaction) => {
    if (editingTransaction) {
      // Update existing transaction
      setTransactions((prev) =>
        prev.map((t) => (t.id === transaction.id ? transaction : t))
      );
      notifySuccess("Salida actualizada exitosamente");
    } else {
      // Add new transaction to the list
      setTransactions((prev) => [transaction, ...prev]);
    }
    setShowForm(false);
    setEditingTransaction(null);
    // The toast is already shown in the TransactionForm component for new transactions
  };

  const handleNewTransaction = () => {
    router.push('/admin/transacciones/nueva-salida');
  };

  const handleCancelForm = () => {
    setShowForm(false);
    setEditingTransaction(null);
  };

  const handleEditTransaction = (transaction) => {
    router.push(`/admin/transacciones/editar/${transaction.id}`);
  };

  const getProviderLabel = useCallback(
    (transaction) => {
      if (transaction?.isInitialExpense && transaction?.providerName) {
        return transaction.providerName;
      }
      if (!transaction?.providerId) return "N/A";
      return providerById.get(transaction.providerId)?.name ?? "N/A";
    },
    [providerById]
  );

  const handleDeleteTransaction = async (transaction) => {
    if (!canDeleteTransactions) {
      notifyError("No tienes permisos para eliminar transacciones");
      return;
    }

    const confirmMessage = `Proveedor: ${getProviderLabel(transaction)}\nMonto: ${formatCurrencyMx(transaction.amount)}\nFecha: ${formatDate(transaction.date)}\n\nEsta acción no se puede deshacer.`;

    if (await confirmar({ titulo: "¿Eliminar esta transacción?", mensaje: confirmMessage })) {
      try {
        await transactionService.delete(
          transaction.id,
          { uid: "admin" },
          "Eliminación manual desde interfaz"
        );
        setTransactions((prev) => prev.filter((t) => t.id !== transaction.id));
        notifySuccess("Transacción eliminada exitosamente");
      } catch (error) {
        console.error("Error deleting transaction:", error);
        notifyError("Error al eliminar la transacción: " + error.message);
      }
    }
  };

  const getConceptHierarchy = useCallback(
    (transaction) => {
      const hierarchy = [];
      if (transaction.generalId) {
        const gn = generalById.get(transaction.generalId)?.name;
        if (gn) hierarchy.push(gn);
      }
      let cn = null;
      if (transaction?.isInitialExpense && transaction?.conceptName) {
        cn = transaction.conceptName;
      } else if (transaction.conceptId) {
        cn = conceptById.get(transaction.conceptId)?.name;
      }
      if (cn && cn !== "N/A") hierarchy.push(cn);
      if (transaction.subconceptId) {
        const sn = subconceptById.get(transaction.subconceptId)?.name;
        if (sn) hierarchy.push(sn);
      }
      return hierarchy.length > 0 ? hierarchy : ["N/A"];
    },
    [generalById, conceptById, subconceptById]
  );

  const getRemainingAmount = (transaction) => {
    // Usar el campo 'balance' guardado en la transacción (actualizado por updateTransactionPaymentStatus)
    if (transaction.balance !== undefined && transaction.balance !== null) {
      return Math.max(0, transaction.balance);
    }
    // Fallback: calcular desde paymentsMap
    const totalAmount = transaction.amount || 0;
    const payments = paymentsMap[transaction.id] || [];
    const paidAmount = sumActivePayments(payments);
    return Math.max(0, totalAmount - paidAmount);
  };

  const getPaidAmount = (transaction) => {
    // Usar el campo 'totalPaid' guardado en la transacción
    if (transaction.totalPaid !== undefined && transaction.totalPaid !== null) {
      return transaction.totalPaid;
    }
    // Fallback: calcular desde paymentsMap
    const payments = paymentsMap[transaction.id] || [];
    return sumActivePayments(payments);
  };

  const getInitialExpenseBadge = (transaction) => {
    if (transaction.isInitialExpense) {
      return (
        <span data-ui="insignia-inicial" className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800 border border-purple-200">
          <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          Inicial
        </span>
      );
    }
    return null;
  };

  const formatDate = (date) => {
    if (!date) return "";
    const dateObj = date.toDate ? date.toDate() : new Date(date);
    
    // Ajustar la fecha para mostrar la fecha correcta en la zona horaria local
    const year = dateObj.getFullYear();
    const month = dateObj.getMonth();
    const day = dateObj.getDate();
    
    // Crear una nueva fecha usando solo año, mes y día para evitar problemas de zona horaria
    const adjustedDate = new Date(year, month, day);
    
    return adjustedDate.toLocaleDateString("es-MX");
  };

  const getStatusBadge = (status, transaction = null) => {
    if (disenoNuevo) {
      return (
        <EstadoPago
          status={status}
          total={transaction?.amount || 0}
          pagado={transaction ? getPaidAmount(transaction) : 0}
          restante={transaction ? getRemainingAmount(transaction) : undefined}
          formatCurrency={formatCurrencyMx}
        />
      );
    }
    const statusConfig = {
      pendiente: {
        color: "bg-red-100 text-red-800 border border-red-200",
        text: "Pendiente",
        icon: (
          <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
              clipRule="evenodd"
            />
          </svg>
        ),
      },
      parcial: {
        color: "bg-yellow-100 text-yellow-800 border border-yellow-200",
        text: "Parcial",
        icon: (
          <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
        ),
      },
      pagado: {
        color: "bg-green-50 text-green-700 border border-green-200",
        text: "Pagado",
        icon: (
          <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
              clipRule="evenodd"
            />
          </svg>
        ),
      },
    };

    const config = statusConfig[status] || statusConfig.pendiente;
    
    if (!transaction) {
      return (
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${config.color}`}
        >
          {config.icon}
          {config.text}
        </span>
      );
    }

    const paidAmount = getPaidAmount(transaction);
    const remainingAmount = getRemainingAmount(transaction);

    return (
      <div className="flex flex-col items-start gap-1">
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${config.color}`}
        >
          {config.icon}
          {config.text}
        </span>
        
        {/* Mostrar monto pagado para estado parcial y pagado */}
        {(status === "parcial" || status === "pagado") && paidAmount > 0 && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-green-50 text-green-700 border border-green-200">
            Pagado: {formatCurrencyMx(paidAmount)}
          </span>
        )}
        
        {/* Mostrar saldo pendiente para estado pendiente y parcial */}
        {(status === "pendiente" || status === "parcial") && remainingAmount > 0 && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-700 border border-gray-300">
            Saldo pendiente: {formatCurrencyMx(remainingAmount)}
          </span>
        )}
      </div>
    );
  };

  const handleViewDetails = (transactionId) => {
    router.push(`/admin/transacciones/detalle/${transactionId}`);
  };

  const filteredTransactions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter((transaction) => {
      const generalName = transaction.generalId
        ? (generalById.get(transaction.generalId)?.name ?? "N/A")
        : "N/A";
      let conceptName = "N/A";
      if (transaction?.isInitialExpense && transaction?.conceptName) {
        conceptName = transaction.conceptName;
      } else if (transaction.conceptId) {
        conceptName = conceptById.get(transaction.conceptId)?.name ?? "N/A";
      }
      const subconceptName = transaction.subconceptId
        ? (subconceptById.get(transaction.subconceptId)?.name ?? "")
        : "";
      const providerName = getProviderLabel(transaction);
      const description = (transaction.description || "").toLowerCase();
      const amountStr = (transaction.amount ?? "").toString();
      const statusStr = (transaction.status ?? "").toString().toLowerCase();
      return (
        generalName.toLowerCase().includes(q) ||
        conceptName.toLowerCase().includes(q) ||
        subconceptName.toLowerCase().includes(q) ||
        providerName.toLowerCase().includes(q) ||
        description.includes(q) ||
        amountStr.includes(q) ||
        statusStr.includes(q)
      );
    });
  }, [
    transactions,
    searchTerm,
    generalById,
    conceptById,
    subconceptById,
    getProviderLabel,
  ]);

  const sortedTransactions = useMemo(
    () =>
      filteredTransactions
        .filter((t) => filtroEstado === "todos" || t.status === filtroEstado)
        .sort(
          (a, b) =>
            (STATUS_SORT_ORDER[a.status] ?? 99) -
            (STATUS_SORT_ORDER[b.status] ?? 99)
        ),
    [filteredTransactions, filtroEstado]
  );

  const statusCounts = useMemo(() => {
    let pendiente = 0;
    let parcial = 0;
    let pagado = 0;
    for (const t of filteredTransactions) {
      if (t.status === "pendiente") pendiente++;
      else if (t.status === "parcial") parcial++;
      else if (t.status === "pagado") pagado++;
    }
    return { pendiente, parcial, pagado };
  }, [filteredTransactions]);

  const { totalPages, startIndex, endIndex, currentTransactions } = useMemo(
    () => {
      const total = sortedTransactions.length;
      const pages = Math.ceil(total / ITEMS_PER_PAGE) || 0;
      const start = (currentPage - 1) * ITEMS_PER_PAGE;
      const end = start + ITEMS_PER_PAGE;
      return {
        totalPages: pages,
        startIndex: start,
        endIndex: end,
        currentTransactions: sortedTransactions.slice(start, end),
      };
    },
    [sortedTransactions, currentPage]
  );

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const exportToCSV = useCallback(() => {
    try {
      if (!tenantId) {
        notifyError("Error: No hay información de tenant disponible");
        return;
      }

      const conceptExportLabel = (t) =>
        t?.isInitialExpense && t?.conceptName
          ? t.conceptName
          : conceptById.get(t.conceptId)?.name ?? "N/A";

      const rows = filteredTransactions.map((t) => {
        const prov = getProviderLabel(t);
        return [
          formatDateIsoLocal(t.date),
          generalById.get(t.generalId)?.name ?? "N/A",
          conceptExportLabel(t),
          subconceptById.get(t.subconceptId)?.name ?? "",
          prov === "N/A" ? "" : prov,
          t.description || "",
          t.amount || 0,
          t.status || "pendiente",
          t.notes || "",
        ];
      });

      const csvContent = rowsToCsvString([SALIDA_CSV_HEADERS, ...rows]);
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const monthYear = currentDate.toLocaleDateString("es-ES", {
        month: "short",
        year: "numeric",
      });
      const tenantSlug = (tenantInfo?.name || "tenant").replace(/\s+/g, "_");
      const fileName = `salidas_${tenantSlug}_${monthYear}.csv`;
      triggerDownloadBlob(blob, fileName);
      notifySuccess(`Archivo CSV exportado: ${fileName}`);
    } catch (error) {
      console.error("Error exporting CSV:", error);
      notifyError("Error al exportar CSV: " + error.message);
    }
  }, [
    tenantId,
    notifyError,
    notifySuccess,
    filteredTransactions,
    generalById,
    conceptById,
    subconceptById,
    getProviderLabel,
    currentDate,
    tenantInfo?.name,
  ]);

  const handleImportCSV = () => {
    if (!tenantId) {
      notifyError(
        "Error: No hay información de tenant disponible para importar"
      );
      return;
    }
    setShowImportModal(true);
  };

  const handleProcessImportCSV = useCallback(
    (file, importTenantId) => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () =>
          reject(new Error("No se pudo leer el archivo"));
        reader.onload = async (e) => {
          try {
            const csvText = e.target.result;
            const lines = csvText.trim().split(/\r?\n/);

            if (lines.length <= 1) {
              throw new Error(
                "El archivo CSV está vacío o solo contiene headers"
              );
            }

            const dataLines = lines
              .slice(1)
              .map((line, index) => ({ line, lineNumber: index + 2 }))
              .filter(({ line }) => {
                const trimmed = line.trim();
                if (!trimmed) return false;
                const cells = splitCsvLine(trimmed);
                return !cells.every(cell => cell === "");
              });

            const importResults = {
              total: dataLines.length,
              successful: 0,
              errors: [],
            };

            for (let i = 0; i < dataLines.length; i++) {
              const { line, lineNumber } = dataLines[i];

              try {
                const values = splitCsvLine(line);

                if (values.length < 7) {
                  throw new Error(
                    `Línea ${lineNumber}: Se esperaban al menos 7 columnas (sin columna Proveedor) u 8+ (con Proveedor y opcional Notas); hay ${values.length}`
                  );
                }

                const dateString = values[0]?.trim();
                if (!dateString) {
                  throw new Error(`Línea ${lineNumber}: La fecha es requerida`);
                }

                const transactionDate = parseTransactionCsvDate(dateString);
                if (!transactionDate) {
                  throw new Error(
                    `Línea ${lineNumber}: Fecha inválida "${dateString}". Use YYYY-MM-DD (recomendado, así exporta el sistema), o DD/MM/YYYY o DD/MM/AA (día primero, formato México)`
                  );
                }

                const hasProviderColumn = values.length >= 8;

                let generalName;
                let conceptName;
                let subconceptName;
                let providerName = "";
                let description;
                let amount;
                let status;
                let notes = "";

                if (hasProviderColumn) {
                  generalName = values[1]?.trim();
                  conceptName = values[2]?.trim();
                  subconceptName = values[3]?.trim();
                  providerName = values[4]?.trim() || "";
                  description = values[5]?.trim();
                  amount = values[6];
                  status = values[7];
                  if (values.length >= 9) {
                    notes = values[8]?.trim() || "";
                  }
                } else {
                  generalName = values[1]?.trim();
                  conceptName = values[2]?.trim();
                  subconceptName = values[3]?.trim();
                  description = values[4]?.trim();
                  amount = values[5];
                  status = values[6];
                }

                const general = generalByName.get(generalName);
                if (!general) {
                  throw new Error(
                    `Línea ${lineNumber}: General "${generalName}" no encontrado`
                  );
                }

                const concept = conceptByName.get(conceptName);
                if (!concept) {
                  throw new Error(
                    `Línea ${lineNumber}: Concepto "${conceptName}" no encontrado`
                  );
                }

                let subconceptId = null;
                if (subconceptName) {
                  const subconcept = subconceptByName.get(subconceptName);
                  if (!subconcept) {
                    throw new Error(
                      `Línea ${lineNumber}: Subconcepto "${subconceptName}" no encontrado`
                    );
                  }
                  subconceptId = subconcept.id;
                }

                let providerId = null;
                if (hasProviderColumn && providerName) {
                  const provider = providerByName.get(providerName);
                  if (!provider) {
                    throw new Error(
                      `Línea ${lineNumber}: Proveedor "${providerName}" no encontrado`
                    );
                  }
                  providerId = provider.id;
                }

                const transactionData = {
                  type: "salida",
                  generalId: general.id,
                  conceptId: concept.id,
                  subconceptId,
                  providerId,
                  description: description || "",
                  amount: parseFloat(String(amount).replace(/,/g, "")) || 0,
                  status: status?.trim()?.toLowerCase() || "pendiente",
                  date: transactionDate,
                  notes: notes || "",
                };

                if (transactionData.amount <= 0) {
                  throw new Error(
                    `Línea ${lineNumber}: El monto debe ser mayor a 0`
                  );
                }

                if (!VALID_SALIDA_STATUSES.includes(transactionData.status)) {
                  throw new Error(
                    `Línea ${lineNumber}: Estado inválido "${transactionData.status}". Use: pendiente, parcial, pagado`
                  );
                }

                await transactionService.create(
                  transactionData,
                  { uid: "import-user" },
                  importTenantId
                );
                importResults.successful++;
              } catch (error) {
                importResults.errors.push(
                  `Línea ${lineNumber}: ${error.message}`
                );
              }
            }

            resolve(importResults);
          } catch (error) {
            reject(error);
          }
        };
        reader.readAsText(file);
      });
    },
    [
      generalByName,
      conceptByName,
      subconceptByName,
      providerByName,
    ]
  );

  return (
    <ProtectedRoute>
      <AdminLayout
        title="Salida"
        breadcrumbs={[
          { name: "Dashboard", href: "/admin/dashboard" },
          { name: "Transacciones" },
          { name: "Salida" },
        ]}
      >
        <div className="space-y-6">
          {disenoNuevo ? (
            <EncabezadoPagina
              titulo="Salidas"
              selectorMes={
                <AdvancedDateSelector
                      currentDate={currentDate}
                      onDateChange={handleDateChange}
                      onSuccess={notifySuccess}
                      onError={notifyError}
                      accentColor="salida"
                                    />
              }
              descripcion={currentMonthName}
              detalle={`${transactions.length} salidas registradas`}
              acciones={
                canManageTransactions && (
                  <>
                    <BotonSecundario onClick={exportToCSV}>
                      <Download className="size-4" aria-hidden="true" />
                      Exportar CSV
                    </BotonSecundario>
                    <BotonSecundario onClick={handleImportCSV}>
                      <Upload className="size-4" aria-hidden="true" />
                      Importar CSV
                    </BotonSecundario>
                    {!showForm && (
                      <BotonPrincipal tipo="salida" onClick={handleNewTransaction}>
                        <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
                        Nueva salida
                      </BotonPrincipal>
                    )}
                  </>
                )
              }
            />
          ) : (
          <>
          {/* Top-right utility buttons */}
          {canManageTransactions && (
            <div className="flex justify-end gap-1.5">
              <button
                onClick={exportToCSV}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors"
              >
                <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                Exportar CSV
              </button>
              <button
                onClick={handleImportCSV}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-purple-700 bg-purple-50 border border-purple-200 rounded-md hover:bg-purple-100 transition-colors"
              >
                <ArrowUpTrayIcon className="h-3.5 w-3.5" />
                Importar CSV
              </button>
            </div>
          )}

          {/* Header with action button */}
          <div className="bg-gradient-to-r from-red-50 to-red-100 rounded-xl p-6 border border-red-200">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
              <div className="flex items-center space-x-4">
                <div className="p-3 bg-red-600 rounded-xl shadow-lg">
                  <ArrowTrendingDownIcon className="h-6 w-6 text-white" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h1 className="text-2xl font-bold text-gray-900">
                      Salidas - {currentMonthName}
                    </h1>
                    <AdvancedDateSelector
                      currentDate={currentDate}
                      onDateChange={handleDateChange}
                      onSuccess={notifySuccess}
                      onError={notifyError}
                    />
                  </div>
                  <p className="text-gray-600 mt-1">
                    Gestiona y realiza seguimiento de todas las salidas de la organización
                  </p>
                  <div className="flex items-center mt-2 text-sm text-gray-500">
                    <ClipboardIcon className="h-4 w-4 mr-1" />
                    {transactions.length} salidas registradas
                  </div>
                </div>
              </div>
              {!showForm && canManageTransactions && (
                <button
                  onClick={handleNewTransaction}
                  className="px-6 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 focus:ring-4 focus:ring-red-500/20 focus:ring-offset-2 flex items-center justify-center transition-all duration-200 shadow-lg hover:shadow-xl font-medium"
                >
                  <PlusIcon className="h-4 w-4 mr-1.5" />
                  Nueva Salida
                </button>
              )}
            </div>
          </div>

          </>
          )}

          {/* Transaction Form */}
          {showForm && (
            <div className="bg-background rounded-lg border border-border overflow-hidden">
              {/* Cabecera consistente (fondo rojo claro para salidas) */}
              <div className="flex items-center justify-between px-6 py-4 bg-red-100 border-b border-red-200">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white/70 rounded-lg text-red-700">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d={editingTransaction ? "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" : "M12 6v6m0 0v6m0-6h6m-6 0H6"}
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-red-800">
                      {editingTransaction ? "Editar Salida" : "Nueva Salida"}
                    </h3>
                    <p className="text-sm text-red-700/80">
                      {editingTransaction
                        ? "Modifica los campos para actualizar la salida"
                        : "Completa los campos para registrar una nueva salida"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleCancelForm}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-red-300 rounded-md text-sm font-medium text-red-800 bg-white hover:bg-red-50 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  Volver
                </button>
              </div>
              <div className="p-6">
                <TransactionForm
                  type="salida"
                  initialData={editingTransaction}
                  onSuccess={handleTransactionSuccess}
                  onCancel={handleCancelForm}
                />
              </div>
            </div>
          )}

          {/* Recent Transactions Table */}
          {!showForm && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-lg overflow-hidden">
              <div className="bg-gradient-to-r from-gray-50 to-gray-100 px-6 py-4 border-b border-gray-200">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center space-x-3">
                    <div data-ui="icono-seccion" className="p-2 bg-red-600 rounded-lg">
                      <ArrowTrendingDownIcon className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        Salidas Recientes
                      </h3>
                      <p className="text-sm text-gray-600">
                        {startIndex + 1}-{Math.min(endIndex, sortedTransactions.length)} de {sortedTransactions.length} gastos
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {disenoNuevo ? (
                      <ContadoresEstado
                        pendiente={statusCounts.pendiente}
                        parcial={statusCounts.parcial}
                        pagado={statusCounts.pagado}
                        total={filteredTransactions.length}
                        seleccion={filtroEstado}
                        onSeleccionar={(estado) => {
                          setFiltroEstado(estado);
                          setCurrentPage(1);
                        }}
                      />
                    ) : (
                    <div className="flex items-center space-x-2">
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        {statusCounts.pendiente} Pendientes
                      </span>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                        {statusCounts.parcial} Parciales
                      </span>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        {statusCounts.pagado} Pagadas
                      </span>
                    </div>
                    )}
                    <div className="w-full md:w-80">
                      <div className="relative">
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={handleSearchChange}
                          placeholder="Buscar por general, concepto, subconcepto, proveedor, descripción, monto o estado..."
                          className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-transparent text-sm bg-white"
                        />
                        <svg
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z"
                          />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="p-12 text-center">
                  <div className="max-w-sm mx-auto">
                    <div className="relative">
                      <div className="animate-spin rounded-full h-16 w-16 border-4 border-gray-200 border-t-red-600 mx-auto"></div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-8 h-8 bg-red-600 rounded-full opacity-20"></div>
                      </div>
                    </div>
                    <p className="text-gray-600 mt-4 font-medium">
                      Cargando gastos...
                    </p>
                    <p className="text-gray-500 text-sm mt-1">
                      Por favor espera un momento
                    </p>
                  </div>
                </div>
              ) : transactions.length === 0 ? (
                <div className="p-12 text-center">
                  <div className="max-w-lg mx-auto">
                    <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
                      <svg
                        className="w-12 h-12 text-gray-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      No hay gastos registrados este mes
                    </h3>
                    <p className="text-gray-600 mb-6">
                      Comienza creando tu primer gasto para gestionar los gastos de tu organización
                    </p>
                    
                    <div className="flex justify-center">
                      <button
                        onClick={handleNewTransaction}
                        className="inline-flex items-center px-6 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 focus:ring-4 focus:ring-red-500/20 transition-all duration-200 font-medium shadow-lg"
                      >
                        <PlusIcon className="w-5 h-5 mr-2" />
                        Crear primer gasto
                      </button>
                    </div>
                  </div>
                </div>
              ) : disenoNuevo && sortedTransactions.length === 0 ? (
                // Diseño nuevo: el filtro de estado o la búsqueda no dejaron nada.
                <div className="px-6 py-12 text-center">
                  <p className="text-[15px] font-semibold text-gray-900">No hay salidas con este filtro</p>
                  <p className="mt-1 text-sm text-gray-600">Prueba con otro estado o con otra búsqueda.</p>
                  {filtroEstado !== "todos" && (
                    <button
                      type="button"
                      onClick={() => {
                        setFiltroEstado("todos");
                        setCurrentPage(1);
                      }}
                      className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-100"
                    >
                      Ver todas
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-muted">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Fecha
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Descripción
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Concepto
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Proveedor
                          </th>
                          <th data-ui="col-monto" className="px-4 py-3 text-left text-xs font-semibold text-red-900 uppercase tracking-wider bg-red-200">
                            Monto
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Estado
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Tipo
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-background divide-y divide-border">
                        {currentTransactions.map((transaction) => (
                            <tr
                              key={transaction.id}
                              className="hover:bg-muted/50"
                            >
                              <td className="px-4 py-3 whitespace-nowrap text-xs text-foreground">
                                {formatDate(transaction.date)}
                              </td>
                              <td className="px-4 py-3 text-xs text-foreground max-w-[220px] break-words">
                                {transaction.description || "—"}
                              </td>
                              <td className="px-4 py-3 text-xs text-foreground">
                                <ConceptHierarchyStacked
                                  levels={getConceptHierarchy(transaction)}
                                />
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-xs text-foreground">
                                {getProviderLabel(transaction)}
                              </td>
                              <td data-ui="col-monto" className="px-4 py-3 whitespace-nowrap text-xs font-semibold text-red-800 bg-red-50">
                                <span className={transaction.voided ? "line-through opacity-60" : ""}>{formatCurrencyMx(transaction.amount)}</span>
                                {transaction.voided && (
                                  <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-700">Anulada</span>
                                )}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {getStatusBadge(transaction.status, transaction)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {transaction.isRecurring ? (
                                  <span data-ui="insignia-recurrente" className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-rose-400 text-white border border-blue-200">
                                    <ArrowPathIcon className="h-4 w-4 mr-1" />
                                    Recurrente
                                  </span>
                                ) : getInitialExpenseBadge(transaction) || (
                                  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                                    <PlusIcon className="h-4 w-4 mr-1" />
                                    Manual
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-xs font-medium">
                                <div className="flex items-center space-x-3">
                                  {canManageTransactions && (
                                    <button
                                      onClick={() => handleEditTransaction(transaction)}
                                      disabled={transaction.locked}
                                      data-ui="accion-fila"
                                    className="bg-orange-100 hover:bg-orange-200 text-orange-600 hover:text-orange-800 py-1.5 px-2.5 rounded-md transition-colors flex items-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-orange-100"
                                      title={
                                        transaction.locked
                                          ? "Viene del punto de venta: se corrige allá, no aquí"
                                          : "Editar gasto"
                                      }
                                    >
                                      <PencilIcon className="h-4 w-4" />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => handleViewDetails(transaction.id)}
                                    data-ui="accion-fila"
                                    className="bg-orange-100 hover:bg-orange-200 text-orange-600 hover:text-orange-800 py-1.5 px-2.5 rounded-md transition-colors cursor-pointer"
                                    title="Ver detalles"
                                  >
                                    <EyeIcon className="h-4 w-4" />
                                  </button>
                                  <div className="hidden">
                                    {canDeleteTransactions && (
                                      <button
                                        onClick={() => handleDeleteTransaction(transaction)}
                                        className="bg-red-100 hover:bg-red-200 text-red-600 hover:text-red-800 py-1.5 px-2.5 rounded-md transition-colors flex items-center"
                                        title="Eliminar gasto"
                                      >
                                        <TrashIcon className="h-4 w-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-border">
                    {currentTransactions.map((transaction) => (
                      <div key={transaction.id} className="p-4">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="flex items-center space-x-2 mb-1 flex-wrap">
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                Gasto
                              </span>
                              {transaction.isRecurring && (
                                <span data-ui="insignia-recurrente" className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                  <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                  </svg>
                                  Recurrente
                                </span>
                              )}
                              {getInitialExpenseBadge(transaction)}
                              {getStatusBadge(transaction.status, transaction)}
                            </div>
                            {transaction.description && (
                              <p className="text-xs text-foreground mb-1 break-words">
                                {transaction.description}
                              </p>
                            )}
                            <div className="mb-1">
                              <ConceptHierarchyStacked
                                levels={getConceptHierarchy(transaction)}
                              />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {getProviderLabel(transaction)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-semibold text-foreground">
                              <span className={transaction.voided ? "line-through opacity-60" : ""}>{formatCurrencyMx(transaction.amount)}</span>
                              {transaction.voided && (
                                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-700">Anulada</span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(transaction.date)}
                            </p>
                          </div>
                        </div>
                        <div className="flex justify-between items-center">
                          <div className="flex space-x-3">
                            {canManageTransactions && (
                              <button
                                onClick={() => handleEditTransaction(transaction)}
                                className="text-sm text-blue-600 hover:text-blue-800 transition-colors flex items-center"
                                title="Editar gasto"
                              >
                                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                                Editar
                              </button>
                            )}
                            <button
                              onClick={() => handleViewDetails(transaction.id)}
                              className="text-sm text-primary hover:text-primary/80 transition-colors"
                            >
                              Ver Detalles
                            </button>
                            <div className="hidden">
                              {canDeleteTransactions && (
                                <button
                                  onClick={() => handleDeleteTransaction(transaction)}
                                  className="text-sm text-red-600 hover:text-red-800 transition-colors flex items-center"
                                  title="Eliminar gasto"
                                >
                                  <TrashIcon className="w-4 h-4 mr-1" />
                                  Eliminar
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="px-6 py-4 border-t border-border">
                      <div className="flex items-center justify-between">
                        <div className="flex-1 flex justify-between sm:hidden">
                          <button
                            onClick={() => handlePageChange(currentPage - 1)}
                            disabled={currentPage === 1}
                            className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Anterior
                          </button>
                          <button
                            onClick={() => handlePageChange(currentPage + 1)}
                            disabled={currentPage === totalPages}
                            className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Siguiente
                          </button>
                        </div>
                        <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm text-gray-700">
                              Mostrando{" "}
                              <span className="font-medium">{startIndex + 1}</span> a{" "}
                              <span className="font-medium">
                                {Math.min(endIndex, sortedTransactions.length)}
                              </span>{" "}
                              de{" "}
                              <span className="font-medium">{sortedTransactions.length}</span>{" "}
                              resultados
                            </p>
                          </div>
                          <div>
                            <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                              <button
                                onClick={() => handlePageChange(currentPage - 1)}
                                disabled={currentPage === 1}
                                className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                                  <path
                                    fillRule="evenodd"
                                    d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                                <span className="sr-only">Anterior</span>
                              </button>
                              
                              {/* Page numbers */}
                              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                                // Show first page, last page, current page, and pages around current page
                                if (
                                  page === 1 ||
                                  page === totalPages ||
                                  Math.abs(page - currentPage) <= 1
                                ) {
                                  return (
                                    <button
                                      key={page}
                                      onClick={() => handlePageChange(page)}
                                      className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                                        page === currentPage
                                          ? "z-10 bg-red-50 border-red-500 text-red-600"
                                          : "bg-white border-gray-300 text-gray-500 hover:bg-gray-50"
                                      }`}
                                    >
                                      {page}
                                    </button>
                                  );
                                } else if (
                                  page === currentPage - 2 ||
                                  page === currentPage + 2
                                ) {
                                  return (
                                    <span
                                      key={page}
                                      className="relative inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-700"
                                    >
                                      ...
                                    </span>
                                  );
                                }
                                return null;
                              })}
                              
                              <button
                                onClick={() => handlePageChange(currentPage + 1)}
                                disabled={currentPage === totalPages}
                                className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <span className="sr-only">Siguiente</span>
                                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                                  <path
                                    fillRule="evenodd"
                                    d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              </button>
                            </nav>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </AdminLayout>

      {/* CSV Import Modal */}
      {showImportModal && (
        <TransactionCsvImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          onSuccess={(message) => {
            notifySuccess(message);
            loadTransactions();
          }}
          onImport={handleProcessImportCSV}
          type="salida"
          tenantId={tenantId}
        />
      )}
    </ProtectedRoute>
  );
};

export default SolicitudesPago;
