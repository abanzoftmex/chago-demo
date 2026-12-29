import { useState, useEffect, useCallback, useMemo } from "react";
import AdminLayout from "../../components/layout/AdminLayout";
import { useToast } from "../../components/ui/Toast";
import { Button } from "../../components/ui/Button";
import SummaryCards from "../../components/dashboard/SummaryCards";
import {
  reportService,
  filterTransactionsByDateRange,
  expandPaymentsToSyntheticTx,
} from "../../lib/services/reportService";
import { paymentService } from "../../lib/services/paymentService";
import { dashboardService } from "../../lib/services/dashboardService";
import { generalService } from "../../lib/services/generalService";
import { conceptService } from "../../lib/services/conceptService";
import { subconceptService } from "../../lib/services/subconceptService";
import { transactionService } from "../../lib/services/transactionService";
import { providerService } from "../../lib/services/providerService";
import { carryoverService } from "../../lib/services/carryoverService";
import { DIVISIONS, formatDivision } from "../../lib/constants/divisions";
import { useAuth } from "../../context/AuthContextMultiTenant";
import { useDisenoNuevo } from "../../lib/hooks/useDisenoNuevo";
import EncabezadoPagina from "../../components/layout/disenoNuevo/EncabezadoPagina";
import useReportStore from "../../lib/stores/reportStore";
import TreeComparisonSection from "../../components/reports/TreeComparisonSection";
import WeeklyBreakdownEntradas from "../../components/reports/WeeklyBreakdownEntradas";
import WeeklyBreakdownSalidas from "../../components/reports/WeeklyBreakdownSalidas";
import { 
  formatCurrency as formatCurrencyUtil, 
  formatCurrencyWithBadge as formatCurrencyWithBadgeUtil, 
  calculateTreeComparison as calculateTreeComparisonUtil, 
  getTreeBalanceByName as getTreeBalanceByNameUtil, 
  isAmboTree as isAmboTreeUtil 
} from "../../lib/utils/reportUtils";
import {
  CalendarIcon,
  DocumentArrowDownIcon,
  ChartBarIcon,
  DocumentTextIcon,
  ClockIcon,
  XMarkIcon,
  EyeIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  QuestionMarkCircleIcon,
} from "@heroicons/react/24/outline";
import Select from "react-select";
import DatePicker, { registerLocale } from "react-datepicker";
import { es } from "date-fns/locale";
import { FileSpreadsheet, FileText } from "lucide-react";

registerLocale("es", es);

// Convierte "YYYY-MM-DD" (local) a Date y viceversa, sin desfase de zona horaria.
const parseYmd = (s) => {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toYmd = (dt) => {
  if (!dt) return "";
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

// Opciones del filtro de Tipo (react-select para evitar el "apachurramiento" del
// <select> nativo en Safari y ser consistente con los demás filtros).
const typeOptions = [
  { value: "", label: "Todos" },
  { value: "entrada", label: "Entrada" },
  { value: "salida", label: "Salida" },
];

// Estilos de react-select para que los filtros de General/Concepto/Subconcepto
// (con búsqueda integrada) se vean consistentes con el resto del formulario.
const selectStyles = {
  control: (provided, state) => ({
    ...provided,
    minHeight: "42px",
    fontSize: "14px",
    borderColor: state.isFocused ? "#3B82F6" : "#D1D5DB",
    boxShadow: state.isFocused ? "0 0 0 2px #3B82F660" : "none",
    "&:hover": {
      borderColor: "#3B82F6",
    },
  }),
  valueContainer: (provided) => ({
    ...provided,
    padding: "0 8px",
  }),
  input: (provided) => ({
    ...provided,
    margin: "0px",
  }),
  menu: (provided) => ({
    ...provided,
    zIndex: 20,
    fontSize: "14px",
  }),
  option: (provided) => ({
    ...provided,
    fontSize: "14px",
    padding: "10px 14px",
  }),
};

// Oculta temporalmente la sección "Desglose de Balance" (poner en true para reactivarla).
const SHOW_BALANCE_BREAKDOWN = false;

const Reportes = () => {
  const { success, error } = useToast();
  const { user, tenantInfo } = useAuth();
  const disenoNuevo = useDisenoNuevo();
  const tenantId = useMemo(() => tenantInfo?.id, [tenantInfo?.id]);
  const { showIncomeInBreakdown, toggleShowIncomeInBreakdown } = useReportStore();
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [calculatingCarryover, setCalculatingCarryover] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [allTransactions, setAllTransactions] = useState([]); // Todas las transacciones sin filtro de fecha
  const [stats, setStats] = useState(null);
  // Dataset "por fecha de pago" (modo Pagos reales): pagos expandidos como
  // transacciones sintéticas + stats calculado sobre ellos.
  const [statsPagados, setStatsPagados] = useState(null);
  const [paymentsInRange, setPaymentsInRange] = useState([]);
  const [paymentsAllSynthetic, setPaymentsAllSynthetic] = useState([]);
  const [generals, setGenerals] = useState([]);
  const [carryoverInfo, setCarryoverInfo] = useState(null);
  const [carryoverStatus, setCarryoverStatus] = useState({
    executed: false,
    canExecute: false,
    data: null
  });
  const [showPaymentStatusInfo, setShowPaymentStatusInfo] = useState(false);
  const [selectedTreeBalance, setSelectedTreeBalance] = useState(null);
  const [selectedTreeTransactions, setSelectedTreeTransactions] = useState(null);
  const [selectedWeekDetail, setSelectedWeekDetail] = useState(null);
  const [selectedBreakdownDetail, setSelectedBreakdownDetail] = useState(null);
  const [showPendingSalidasModal, setShowPendingSalidasModal] = useState(false);
  const [pendingSalidasTransactions, setPendingSalidasTransactions] = useState([]);

  // Se recuerda la última selección de filtros del usuario (misma máquina/navegador),
  // para que al volver a Reportes encuentre lo que dejó. Init perezoso desde localStorage.
  const REPORTES_FILTERS_KEY = "reportesFilters";
  const defaultFilters = {
    startDate: "",
    endDate: "",
    type: "",
    montos: "",
    generalId: "",
    conceptId: "",
    subconceptId: "",
    division: "",
  };
  const [filters, setFilters] = useState(() => {
    if (typeof window === "undefined") return defaultFilters;
    try {
      const saved = JSON.parse(localStorage.getItem(REPORTES_FILTERS_KEY) || "null");
      if (saved && typeof saved === "object") return { ...defaultFilters, ...saved };
    } catch {
      /* localStorage no disponible o corrupto: se usan los defaults */
    }
    return defaultFilters;
  });
  const [currentDate, setCurrentDate] = useState(new Date());

  // Persistir los filtros ante cualquier cambio (rango, tipo, montos, árbol...).
  useEffect(() => {
    try {
      localStorage.setItem(REPORTES_FILTERS_KEY, JSON.stringify(filters));
    } catch {
      /* almacenamiento no disponible: no es crítico */
    }
  }, [filters]);

  // Label del período derivado del RANGO real de filtros (no del mes del selector):
  // - Si el rango es un mes calendario completo -> nombre del mes ("Septiembre de 2026").
  // - Si es un rango personalizado -> "1 sept 2026 – 15 sept 2026".
  const currentMonthName = useMemo(() => {
    const parse = (s) => {
      if (!s) return null;
      if (s instanceof Date) return s;
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const cap = (str) => str.charAt(0).toUpperCase() + str.slice(1);
    const start = parse(filters.startDate);
    const end = parse(filters.endDate);

    if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) {
      return cap(
        currentDate.toLocaleDateString("es-ES", {
          month: "long",
          year: "numeric",
        })
      );
    }

    // ¿El rango cubre exactamente un mes calendario completo?
    const lastDay = new Date(
      end.getFullYear(),
      end.getMonth() + 1,
      0
    ).getDate();
    const esMesCompleto =
      start.getDate() === 1 &&
      end.getDate() === lastDay &&
      start.getMonth() === end.getMonth() &&
      start.getFullYear() === end.getFullYear();

    if (esMesCompleto) {
      return cap(
        start.toLocaleDateString("es-ES", { month: "long", year: "numeric" })
      );
    }

    const fmt = (dt) =>
      dt.toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    return `${fmt(start)} – ${fmt(end)}`;
  }, [filters.startDate, filters.endDate, currentDate]);

  // Texto largo del período para el subtítulo del reporte:
  // - Mes completo -> "Reporte del mes de Septiembre de 2026".
  // - Rango personalizado -> "Reporte del 1 de Septiembre de 2026 al 15 de Septiembre de 2026".
  const reportPeriodLabel = useMemo(() => {
    const MESES = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
    ];
    const parse = (s) => {
      if (!s) return null;
      if (s instanceof Date) return s;
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const start = parse(filters.startDate);
    const end = parse(filters.endDate);
    if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) {
      return "Reporte General";
    }

    const lastDay = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
    const esMesCompleto =
      start.getDate() === 1 &&
      end.getDate() === lastDay &&
      start.getMonth() === end.getMonth() &&
      start.getFullYear() === end.getFullYear();

    if (esMesCompleto) {
      return `Reporte del mes de ${MESES[start.getMonth()]} de ${start.getFullYear()}`;
    }

    const largo = (dt) =>
      `${dt.getDate()} de ${MESES[dt.getMonth()]} de ${dt.getFullYear()}`;
    return `Reporte del ${largo(start)} al ${largo(end)}`;
  }, [filters.startDate, filters.endDate]);

  // Opciones del filtro de montos a mostrar:
  // - "" (Todos): montos registrados de las transacciones (campo amount).
  // - "pagados": solo los pagos efectivamente realizados/registrados (totalPaid).
  const montosOptions = [
    { value: "", label: "Todos" },
    { value: "pagados", label: "Pagos reales realizados" },
  ];

  const [concepts, setConcepts] = useState([]);
  const [subconcepts, setSubconcepts] = useState([]);
  const [providers, setProviders] = useState([]);

  useEffect(() => {
    const initializePage = async () => {
      // Only load if we have tenant info
      if (tenantId) {
        await loadReferenceData();
        // Si había filtros recordados con rango, se respetan (solo se alinea el mes de
        // navegación); si no, se usa el rango por defecto (mes actual).
        if (filters.startDate) {
          const [y, m, d] = filters.startDate.split("-").map(Number);
          if (y && m && d) setCurrentDate(new Date(y, m - 1, d));
        } else {
          handleDateChange(currentDate);
        }
      }
    };
    initializePage();
  }, [tenantId]);

  const handleDateChange = (newDate) => {
    setCurrentDate(newDate);
    const startOfMonth = new Date(newDate.getFullYear(), newDate.getMonth(), 1);
    const endOfMonth = new Date(
      newDate.getFullYear(),
      newDate.getMonth() + 1,
      0
    );

    // Format dates to YYYY-MM-DD without timezone conversion
    const formatDateLocal = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    // Update filters with proper time handling
    setFilters((prev) => ({
      ...prev,
      startDate: formatDateLocal(startOfMonth),
      endDate: formatDateLocal(endOfMonth),
    }));
  };

  const loadReferenceData = async () => {
    try {
      if (!tenantId) {
        console.error("No tenant ID available");
        return;
      }

      const [generalsData, conceptsData, subconceptsData, providersData] = await Promise.all([
        generalService.getAll(tenantId),
        conceptService.getAll(tenantId),
        subconceptService.getAll(tenantId),
        providerService.getAll(tenantId),
      ]);
      setGenerals(generalsData);
      setConcepts(conceptsData);
      setSubconcepts(subconceptsData);
      setProviders(providersData);
    } catch (err) {
      console.error("Error loading reference data:", err);
      error("Error al cargar datos de referencia");
    }
  };

  // Determinar el tipo de transacción basado en los filtros seleccionados
  // Ahora es simple porque los filtros están en cascada y siempre tenemos el tipo
  const getFilteredTransactionType = () => {
    // Si hay filtro de tipo, retornarlo (siempre debe estar si hay general/concepto/subconcepto)
    return filters.type || null;
  };

  const calculateCarryoverManually = async () => {
    try {
      setCalculatingCarryover(true);
      
      // Obtener año y mes del reporte actual
      const startDateParts = filters.startDate.split('-');
      const year = parseInt(startDateParts[0]);
      const month = parseInt(startDateParts[1]);

      // console.log(`Calculando arrastre manualmente para ${month}/${year}`);
      
      // Calcular y guardar el arrastre
      const carryoverData = await carryoverService.calculateAndSaveCarryover(year, month, tenantId);
      
      success(`Arrastre calculado: ${carryoverData.saldoArrastre.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })} para ${month}/${year}`);
      
      // Actualizar el estado
      setCarryoverStatus({
        calculated: true,
        executed: true,
        canExecute: false,
        data: carryoverData
      });
      
      // Regenerar el reporte para mostrar el nuevo arrastre
      if (stats) {
        await generateReport();
      }
    } catch (err) {
      console.error('Error calculando arrastre:', err);
      error('Error al calcular el arrastre: ' + err.message);
    } finally {
      setCalculatingCarryover(false);
    }
  };

  const generateReport = useCallback(async () => {
    // Sin negocio no hay reporte (ni arrastre): el efecto que llama aquí ya lo
    // espera, pero esta guarda evita que una versión vieja corra sin tenant.
    if (!tenantId) return;
    try {
      setLoading(true);

      // Construir fechas correctamente para evitar problemas de zona horaria
      let startDate = null;
      let endDate = null;

      if (filters.startDate) {
        const startParts = filters.startDate.split('-');
        startDate = new Date(parseInt(startParts[0]), parseInt(startParts[1]) - 1, parseInt(startParts[2]), 0, 0, 0, 0);
      }

      if (filters.endDate) {
        const endParts = filters.endDate.split('-');
        // Set endDate to end of day (23:59:59.999) to include all transactions of that day
        endDate = new Date(parseInt(endParts[0]), parseInt(endParts[1]) - 1, parseInt(endParts[2]), 23, 59, 59, 999);
      }

      const filterData = {
        ...filters,
        startDate: startDate,
        endDate: endDate,
        conceptId: filters.conceptId || null,
        subconceptId: filters.subconceptId || null,
        division: filters.division || null,
      };

      // Verificar si estamos viendo el mes actual y calcular arrastre automáticamente
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;

      if (filterData.startDate && filterData.endDate) {
        const filterYear = filterData.startDate.getFullYear();
        const filterMonth = filterData.startDate.getMonth() + 1;

        // Si estamos viendo el mes actual, verificar arrastre automáticamente
        if (filterYear === currentYear && filterMonth === currentMonth) {
          // console.log('Verificando cálculo de arrastre automático para el mes actual...');
          try {
            const carryoverResult = await reportService.checkAndCalculateCarryoverIfNeeded(tenantId);
            if (carryoverResult.calculated) {
              // console.log('✅ Arrastre calculado automáticamente:', carryoverResult.message);
            } else if (carryoverResult.error) {
              console.warn('Error en verificación de arrastre:', carryoverResult.message);
            }
          } catch (error) {
            console.warn('Error verificando arrastre automático:', error.message);
          }
        }
      }

      // Una sola lectura de la colección; se reutiliza como caché en ambas
      // llamadas para evitar múltiples lecturas completas (período + arrastre).
      const allTransactionsCache = await transactionService.getAll(
        {},
        tenantId
      );

      // Cargar transacciones filtradas por período
      const transactionsData = await reportService.getFilteredTransactions(
        filterData,
        tenantId,
        { allTransactionsCache }
      );
      const statsData = await reportService.generateReportStats(
        transactionsData,
        filterData,
        tenantId
      );

      // Cargar TODAS las transacciones (sin filtro de fecha) para calcular arrastre
      const allTransactionsData = await reportService.getFilteredTransactions(
        {
          ...filterData,
          startDate: null,
          endDate: null,
        },
        tenantId,
        { allTransactionsCache }
      );

      // Enriquecer allTransactions con nombre de proveedor
      const enrichedAllTransactions = allTransactionsData.map(transaction => {
        const provider = providers.find(p => p.id === transaction.providerId);
        return {
          ...transaction,
          providerName: provider?.name || null
        };
      });

      setTransactions(transactionsData);
      setAllTransactions(enrichedAllTransactions);
      setStats(statsData);

      success("Reporte generado exitosamente");
    } catch (err) {
      console.error("Error generating report:", err);
      error("Error al generar el reporte");
    } finally {
      setLoading(false);
    }
    // tenantId va en las dependencias: sin él, al refrescar la página el efecto
    // corría la versión del primer render (tenant aún sin cargar) y el arrastre
    // fallaba con «Tenant ID es requerido para el arrastre mensual».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, filters.startDate, filters.endDate, filters.type, filters.generalId, filters.conceptId, filters.subconceptId, filters.division, providers]);

  const loadPendingSalidasTransactions = async () => {
    try {
      // Get all transactions from the current period
      const allTransactions = await transactionService.getAll({
        type: 'salida'
      }, tenantId);

      // Filter by date range and status (pendiente or parcial)
      const startDate = new Date(filters.startDate);
      const endDate = new Date(filters.endDate);

      const pendingTransactions = allTransactions.filter(transaction => {
        const transactionDate = transaction.date?.toDate ? transaction.date.toDate() : new Date(transaction.date);
        const isInRange = transactionDate >= startDate && transactionDate <= endDate;
        const isPendingOrPartial = transaction.status === 'pendiente' || transaction.status === 'parcial';
        return isInRange && isPendingOrPartial;
      });

      // Get reference data for display
      if (!tenantId) {
        console.error("No tenant ID available");
        return;
      }

      const [conceptsData, subconceptsData, providersData, generalsData] = await Promise.all([
        conceptService.getAll(tenantId),
        subconceptService.getAll(tenantId),
        providerService.getAll(tenantId),
        generalService.getAll(tenantId)
      ]);

      // Enrich transactions with reference data
      const enrichedTransactions = pendingTransactions.map(transaction => ({
        ...transaction,
        conceptName: conceptsData.find(c => c.id === transaction.conceptId)?.name || 'Sin concepto',
        subconceptName: subconceptsData.find(s => s.id === transaction.subconceptId)?.name || 'Sin subconcepto',
        providerName: providersData.find(p => p.id === transaction.providerId)?.name || 'Sin proveedor',
        generalName: generalsData.find(g => g.id === transaction.generalId)?.name || 'Sin categoría'
      }));

      setPendingSalidasTransactions(enrichedTransactions);
      setShowPendingSalidasModal(true);
    } catch (err) {
      console.error("Error loading pending salidas:", err);
      error("Error al cargar salidas pendientes");
    }
  };

  const loadCarryoverInfo = useCallback(async () => {
    try {
      if (filters.startDate) {
        // Parsear la fecha correctamente evitando problemas de zona horaria
        let startDateStr = filters.startDate;
        if (filters.startDate instanceof Date) {
          startDateStr = filters.startDate.toISOString().split('T')[0];
        }

        const startDateParts = startDateStr.split('-');
        const year = parseInt(startDateParts[0]);
        const month = parseInt(startDateParts[1]);

        // console.log(`checkCarryoverStatus: startDate=${startDateStr}, year=${year}, month=${month}`);

        const status = await reportService.getCarryoverStatus(year, month, tenantId);
        // console.log(`checkCarryoverStatus: status recibido:`, status);

        setCarryoverStatus(status);
        setCarryoverInfo(status.data);
      }
    } catch (err) {
      console.warn("No se pudo cargar información de arrastre:", err.message);
      setCarryoverInfo(null);
      setCarryoverStatus({
        executed: false,
        canExecute: false,
        data: null
      });
    }
  }, [filters.startDate, tenantId]);

  // useEffect para generar reporte cuando cambian los filtros
  // Debe estar después de las definiciones de generateReport y loadCarryoverInfo
  // Genera el reporte siempre que haya fechas (para mostrar estadísticas generales)
  // Las secciones de desglose solo se mostrarán si hay tipo seleccionado (validación en el render)
  useEffect(() => {
    // Requiere tenant listo: con filtros recordados (localStorage) las fechas ya
    // existen en el primer render, antes de que cargue el tenant; sin este guard el
    // arrastre truena con "Tenant ID es requerido". Al llegar tenantId se re-ejecuta.
    if (tenantId && filters.startDate && filters.endDate) {
      generateReport();
      loadCarryoverInfo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, filters.startDate, filters.endDate, filters.type, filters.generalId, filters.conceptId, filters.subconceptId, filters.division]);

  // Dataset "por fecha de pago" SOLO cuando el modo Pagos reales está activo.
  // Perezoso y aislado del reporte registrado (así "Todos" no lee pagos ni recalcula).
  useEffect(() => {
    if (filters.montos !== "pagados") return;
    const tid = tenantInfo?.id;
    if (!tid || !stats) return; // esperar a que exista un reporte generado
    let cancelled = false;
    (async () => {
      try {
        let startDate = null;
        let endDate = null;
        if (filters.startDate) {
          const p = filters.startDate.split("-");
          startDate = new Date(+p[0], +p[1] - 1, +p[2], 0, 0, 0, 0);
        }
        if (filters.endDate) {
          const p = filters.endDate.split("-");
          endDate = new Date(+p[0], +p[1] - 1, +p[2], 23, 59, 59, 999);
        }
        const filterData = {
          ...filters,
          startDate,
          endDate,
          conceptId: filters.conceptId || null,
          subconceptId: filters.subconceptId || null,
          division: filters.division || null,
        };
        const paymentsRaw = await paymentService.getAll(tid);
        if (cancelled) return;
        const txById = new Map((allTransactions || []).map((t) => [t.id, t]));
        const syntheticAll = expandPaymentsToSyntheticTx(paymentsRaw, txById);
        const rangeFilters = {
          type: filterData.type || undefined,
          generalId: filterData.generalId || undefined,
          conceptId: filterData.conceptId || undefined,
          subconceptId: filterData.subconceptId || undefined,
          division: filterData.division || undefined,
        };
        const syntheticInRange =
          startDate && endDate
            ? filterTransactionsByDateRange(syntheticAll, startDate, endDate, rangeFilters)
            : syntheticAll;
        const statsPagadosData = await reportService.generateReportStats(
          syntheticInRange,
          filterData,
          tid
        );
        if (cancelled) return;
        setPaymentsAllSynthetic(syntheticAll);
        setPaymentsInRange(syntheticInRange);
        setStatsPagados(statsPagadosData);
      } catch (e) {
        console.error("Error building payments dataset (reportes):", e);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    filters.montos,
    filters.startDate,
    filters.endDate,
    filters.type,
    filters.generalId,
    filters.conceptId,
    filters.subconceptId,
    filters.division,
    stats,
    allTransactions,
    tenantInfo?.id,
  ]);

  const handleFilterChange = (field, value) => {
    setFilters((prev) => {
      const newFilters = { ...prev, [field]: value };

      // Limpiar filtros dependientes en cascada
      if (field === "type") {
        // Si cambia el tipo, limpiar general, concepto y subconcepto
        newFilters.generalId = "";
        newFilters.conceptId = "";
        newFilters.subconceptId = "";
      } else if (field === "generalId") {
        // Si cambia el general, limpiar concepto y subconcepto
        newFilters.conceptId = "";
        newFilters.subconceptId = "";
      } else if (field === "conceptId") {
        // Si cambia el concepto, limpiar subconcepto
        newFilters.subconceptId = "";
      }

      return newFilters;
    });
  };

  // Filtrar generals por tipo seleccionado (incluir tipo 'ambos')
  const getFilteredGenerals = () => {
    if (!filters.type) {
      return [];
    }
    return generals.filter((general) => general.type === filters.type || general.type === 'ambos');
  };

  // Filtrar concepts por general seleccionado (incluir tipo 'ambos')
  const getFilteredConcepts = () => {
    if (!filters.generalId) {
      return [];
    }
    return concepts.filter((concept) => concept.generalId === filters.generalId);
  };

  // Filtrar subconcepts por concepto seleccionado

  const getFilteredSubconcepts = () => {
    if (!filters.conceptId) {
      return [];
    }
    return subconcepts.filter(
      (subconcept) => subconcept.conceptId === filters.conceptId
    );
  };

  const exportToExcel = async () => {
    try {
      setExporting(true);
      const filename = await reportService.exportToExcel(
        transactions,
        stats,
        filters,
        tenantId
      );
      success(`Reporte exportado a Excel: ${filename}`);
    } catch (err) {
      console.error("Error exporting to Excel:", err);
      error("Error al exportar a Excel");
    } finally {
      setExporting(false);
    }
  };

  const exportToPDF = async () => {
    try {
      setExporting(true);
      const filename = await reportService.exportToPDF(
        transactions,
        stats,
        filters,
        tenantId,
        { nombreNegocio: tenantInfo?.nombreEmpresa || "" }
      );
      success(`Reporte exportado a PDF: ${filename}`);
    } catch (err) {
      console.error("Error exporting to PDF:", err);
      error(`Error al exportar a PDF: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  const formatCurrency = (amount) => {
    return formatCurrencyUtil(amount);
  };

  // Formatea moneda con badge amarillo para números negativos (práctica contable)
  const formatCurrencyWithBadge = (amount) => {
    return formatCurrencyWithBadgeUtil(amount);
  };

  const formatPercentage = (amount, total) => {
    if (total === 0) return "0%";
    const percentage = (amount / total) * 100;
    return `${percentage.toFixed(1)}%`;
  };

  // Función para determinar si una categoría/concepto es principalmente ingreso
  const isMainlyIncome = (data) => {
    return data.entradas > 0 && data.salidas === 0;
  };

  // Función para formatear el porcentaje según si es ingreso o gasto
  const formatSmartPercentage = (data, totalSalidas, totalEntradas) => {
    if (isMainlyIncome(data)) {
      // Es un ingreso, calcular porcentaje del total de ingresos
      return (
        <span className="flex items-center">
          <ArrowUpIcon className="h-4 w-4 mr-1" />
          {formatPercentage(data.entradas, totalEntradas)}
        </span>
      );
    } else {
      // Es un gasto, calcular porcentaje del total de gastos
      return (
        <span className="flex items-center">
          <ArrowDownIcon className="h-4 w-4 mr-1" />
          {formatPercentage(data.salidas, totalSalidas)}
        </span>
      );
    }
  };

  // Modo Pagos reales: se usa el dataset "por fecha de pago" (statsPagados / pagos
  // sintéticos) en las secciones de montos. El dataset ya codifica el modo, por eso
  // los componentes reciben soloPagados=false. Las secciones de estatus usan `stats`.
  const soloPagados = filters.montos === "pagados";
  const activeStatsBase = soloPagados ? statsPagados : stats;
  const activeTx = soloPagados ? paymentsInRange : transactions;
  const activeAllTx = soloPagados ? paymentsAllSynthetic : allTransactions;

  // En modo "Pagos reales", la columna "Por Pagar" del desglose es el saldo
  // pendiente de las transacciones ORIGEN de los pagos del rango (no de los pagos,
  // que siempre son balance 0). Se deduplica por transacción para no sumar el mismo
  // saldo por cada pago, y se llavea por nombre igual que generateReportStats.
  const paymentsPendingByLevel = useMemo(() => {
    const byGen = {};
    const byCon = {};
    const bySub = {};
    if (!soloPagados) return { byGen, byCon, bySub };
    const genMap = Object.fromEntries((generals || []).map((g) => [g.id, g.name]));
    const conMap = Object.fromEntries((concepts || []).map((c) => [c.id, c.name]));
    const subMap = Object.fromEntries((subconcepts || []).map((s) => [s.id, s.name]));
    const seen = new Set();
    (paymentsInRange || []).forEach((p) => {
      if (seen.has(p.transactionId)) return;
      seen.add(p.transactionId);
      const bal = p.parentBalance || 0;
      const gn = genMap[p.generalId] || "Sin categoría general";
      const cn = conMap[p.conceptId] || "Sin concepto";
      const sn = subMap[p.subconceptId] || "Sin subconcepto";
      byGen[gn] = (byGen[gn] || 0) + bal;
      byCon[cn] = (byCon[cn] || 0) + bal;
      bySub[sn] = (bySub[sn] || 0) + bal;
    });
    return { byGen, byCon, bySub };
  }, [soloPagados, paymentsInRange, generals, concepts, subconcepts]);

  // En modo Pagos reales, los breakdown vienen de pagos (pending = 0). Se inyecta el
  // "Por Pagar" real (saldo de las transacciones origen) para que las tablas de
  // desglose lo muestren sin cambiar su celda. En modo Todos se usa tal cual.
  const activeStats = useMemo(() => {
    if (!soloPagados || !activeStatsBase) return activeStatsBase;
    // General: solo los grupos con pagos en el rango, con su "Por Pagar" real.
    const injectPending = (bd, map) => {
      const out = {};
      Object.entries(bd || {}).forEach(([name, d]) => {
        const pend = map[name] || 0;
        out[name] = { ...d, pendingEntradas: pend, pendingSalidas: pend };
      });
      return out;
    };
    // Concepto/Subconcepto: se listan TODOS los que tienen transacciones en el rango
    // (registrados) aunque no tengan pagos aún (Monto pagado 0, "me deben todo"), unidos
    // con los que sí tuvieron pagos. El "Por Pagar" es el saldo de las transacciones del
    // período (registrado); si el grupo solo aparece por un pago de una transacción fuera
    // del rango, se usa el saldo de esa transacción origen.
    const mergeLevel = (paidBd, regBd, pendMap) => {
      const out = {};
      const names = new Set([
        ...Object.keys(paidBd || {}),
        ...Object.keys(regBd || {}),
      ]);
      names.forEach((name) => {
        const paid = paidBd?.[name];
        const reg = regBd?.[name];
        const pe = reg ? reg.pendingEntradas || 0 : pendMap[name] || 0;
        const ps = reg ? reg.pendingSalidas || 0 : pendMap[name] || 0;
        out[name] = {
          entradas: paid?.entradas || 0,
          salidas: paid?.salidas || 0,
          paidEntradas: paid?.paidEntradas || 0,
          paidSalidas: paid?.paidSalidas || 0,
          pendingEntradas: pe,
          pendingSalidas: ps,
          total: paid?.total || 0,
          count: paid?.count || 0,
        };
      });
      return out;
    };
    return {
      ...activeStatsBase,
      generalBreakdown: injectPending(activeStatsBase.generalBreakdown, paymentsPendingByLevel.byGen),
      conceptBreakdown: mergeLevel(activeStatsBase.conceptBreakdown, stats?.conceptBreakdown, paymentsPendingByLevel.byCon),
      subconceptBreakdown: mergeLevel(activeStatsBase.subconceptBreakdown, stats?.subconceptBreakdown, paymentsPendingByLevel.bySub),
    };
  }, [soloPagados, activeStatsBase, paymentsPendingByLevel, stats]);

  // Función para calcular comparativos por árbol (General → Concepto → Subconcepto)
  // Solo para árboles de tipo 'ambos' que tienen transacciones de entrada y salida
  const calculateTreeComparison = () => {
    return calculateTreeComparisonUtil(
      activeAllTx,
      activeStats,
      filters,
      generals,
      concepts,
      false
    );
  };

  // Función para obtener el balance de un árbol específico por su nombre completo
  const getTreeBalanceByName = (treeString) => {
    return getTreeBalanceByNameUtil(treeString, calculateTreeComparison);
  };

  // Abre el modal de detalle de un desglose (general | concepto | subconcepto):
  // sus transacciones DENTRO del rango seleccionado (y del tipo filtrado),
  // con monto, pagado y por pagar.
  const openBreakdownDetail = (level, name) => {
    const type = getFilteredTransactionType();
    const parseLocal = (s) => {
      if (!s) return null;
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const rStart = parseLocal(filters.startDate);
    const rEnd = parseLocal(filters.endDate);
    if (rEnd) rEnd.setHours(23, 59, 59, 999);

    const genMap = Object.fromEntries(generals.map((g) => [g.id, g.name]));
    const conMap = Object.fromEntries(concepts.map((c) => [c.id, c.name]));
    const subMap = Object.fromEntries(subconcepts.map((s) => [s.id, s.name]));
    // Los nombres/fallbacks deben coincidir con las claves de *Breakdown en stats.
    const nameOf = (t) => {
      if (level === "general") return genMap[t.generalId] || "Sin categoría general";
      if (level === "concepto") return conMap[t.conceptId] || "Sin concepto";
      return subMap[t.subconceptId] || "Sin subconcepto";
    };

    // En modo Pagos reales, activeTx son los pagos (fechados por pago); en Todos,
    // las transacciones registradas.
    const rows = (activeTx || []).filter((t) => {
      if (type && t.type !== type) return false;
      if (nameOf(t) !== name) return false;
      if (rStart && rEnd) {
        const d = t.date?.toDate ? t.date.toDate() : new Date(t.date);
        if (isNaN(d.getTime()) || d < rStart || d > rEnd) return false;
      }
      return true;
    });

    setSelectedBreakdownDetail({ level, name, type, transactions: rows });
  };

  // Función para verificar si un árbol es de tipo "ambos"
  const isAmboTree = (treeString) => {
    return isAmboTreeUtil(treeString, generals);
  };

  return (
    <AdminLayout
      title="Reportes"
      breadcrumbs={[
        { name: "Dashboard", href: "/admin/dashboard" },
        { name: "Reportes" },
      ]}
    >
      <div data-ui="pagina-reportes" className="space-y-6">
        {disenoNuevo && <EncabezadoPagina titulo="Reportes" descripcion={reportPeriodLabel} />}
        {/* Filters Section */}
        <div className="bg-background rounded-lg border border-border p-6">
          {!disenoNuevo && (
          <div className="mb-4">
            <h2 className="text-xl font-semibold text-foreground flex items-center">
              <ChartBarIcon className="h-5 w-5 mr-2" />
              Reporte General
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {reportPeriodLabel}
            </p>
          </div>
          )}

          {/* Primera fila: Rango de fechas + Tipo + Estatus */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Date Range (selector de rango con calendario) */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Rango de Fechas
              </label>
              <DatePicker
                selectsRange
                startDate={parseYmd(filters.startDate)}
                endDate={parseYmd(filters.endDate)}
                onChange={([s, e]) =>
                  setFilters((prev) => ({
                    ...prev,
                    startDate: toYmd(s),
                    endDate: toYmd(e),
                  }))
                }
                dateFormat="dd/MM/yyyy"
                locale="es"
                isClearable
                placeholderText="Selecciona un rango"
                wrapperClassName="w-full"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Type Filter */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Tipo
              </label>
              <Select
                value={
                  typeOptions.find((o) => o.value === filters.type) ||
                  typeOptions[0]
                }
                onChange={(opt) => handleFilterChange("type", opt?.value || "")}
                options={typeOptions}
                styles={selectStyles}
                isSearchable={false}
              />
            </div>

            {/* Montos Filter */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Montos
              </label>
              <Select
                value={
                  montosOptions.find((o) => o.value === filters.montos) ||
                  montosOptions[0]
                }
                onChange={(opt) =>
                  handleFilterChange("montos", opt?.value || "")
                }
                options={montosOptions}
                styles={selectStyles}
                isSearchable={false}
              />
            </div>
          </div>

          {/* Segunda fila: General → Concepto → Subconcepto */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
            {/* General Filter */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                General
              </label>
              {(() => {
                const options = getFilteredGenerals().map((g) => ({
                  value: g.id,
                  label: g.name,
                }));
                return (
                  <Select
                    value={
                      options.find((o) => o.value === filters.generalId) || null
                    }
                    onChange={(opt) =>
                      handleFilterChange("generalId", opt?.value || "")
                    }
                    options={options}
                    styles={selectStyles}
                    isDisabled={!filters.type}
                    isClearable
                    isSearchable
                    placeholder={
                      !filters.type ? "Selecciona un tipo primero" : "Todos"
                    }
                    noOptionsMessage={() => "Sin resultados"}
                  />
                );
              })()}
            </div>

            {/* Concept Filter */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Concepto
              </label>
              {(() => {
                const options = getFilteredConcepts().map((c) => ({
                  value: c.id,
                  label: c.name,
                }));
                return (
                  <Select
                    value={
                      options.find((o) => o.value === filters.conceptId) || null
                    }
                    onChange={(opt) =>
                      handleFilterChange("conceptId", opt?.value || "")
                    }
                    options={options}
                    styles={selectStyles}
                    isDisabled={!filters.generalId}
                    isClearable
                    isSearchable
                    placeholder={
                      !filters.generalId
                        ? "Selecciona un general primero"
                        : "Todos"
                    }
                    noOptionsMessage={() => "Sin resultados"}
                  />
                );
              })()}
            </div>

            {/* Subconcept Filter */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Sub-concepto
              </label>
              {(() => {
                const options = getFilteredSubconcepts().map((s) => ({
                  value: s.id,
                  label: s.name,
                }));
                return (
                  <Select
                    value={
                      options.find((o) => o.value === filters.subconceptId) ||
                      null
                    }
                    onChange={(opt) =>
                      handleFilterChange("subconceptId", opt?.value || "")
                    }
                    options={options}
                    styles={selectStyles}
                    isDisabled={!filters.conceptId}
                    isClearable
                    isSearchable
                    placeholder={
                      !filters.conceptId
                        ? "Selecciona un concepto primero"
                        : "Todos"
                    }
                    noOptionsMessage={() => "Sin resultados"}
                  />
                );
              })()}
            </div>
          </div>

          <div className="flex justify-between items-center mt-4">
            <Button
              onClick={generateReport}
              disabled={loading}
              variant="primary"
              size="md"
              data-ui="boton-principal"
              className={disenoNuevo ? "inline-flex items-center" : "inline-flex items-center !bg-[#38425b] hover:!bg-[#2f3749] focus:!ring-[#38425b]"}
            >
              {loading ? "Generando..." : "Generar Reporte"}
            </Button>

            {disenoNuevo ? (
              // Diseño nuevo: cada exportación con el color e icono de su formato
              // (verde de Excel, rojo de PDF) para reconocerlas de un vistazo.
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportToExcel}
                  disabled={!stats || exporting}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#217346] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#185c37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#217346] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                  {exporting ? "Exportando..." : "Exportar Excel"}
                </button>
                <button
                  type="button"
                  onClick={exportToPDF}
                  disabled={!stats || exporting}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#d93025] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#b3261e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d93025] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  {exporting ? "Exportando..." : "Exportar PDF"}
                </button>
              </div>
            ) : (
            <div className="flex space-x-2">
              <Button
                onClick={exportToExcel}
                disabled={!stats || exporting}
                variant="outline"
                size="sm"
                data-ui="boton-secundario"
                className="inline-flex items-center border-green-500 text-green-600 hover:bg-green-50"
              >
                <DocumentArrowDownIcon className="h-4 w-4 mr-2" />
                {exporting ? "Exportando..." : "Excel"}
              </Button>
              <Button
                onClick={exportToPDF}
                disabled={!stats || exporting}
                variant="outline"
                size="sm"
                data-ui="boton-secundario"
                className="inline-flex items-center border-red-500 text-red-600 hover:bg-red-50"
              >
                <DocumentArrowDownIcon className="h-4 w-4 mr-2" />
                {exporting ? "Exportando..." : "PDF"}
              </Button>
            </div>
            )}
          </div>
        </div>

        {/* Statistics Summary */}
        {activeStats && (() => {
          // Preparar los datos para SummaryCards. En modo "Pagos reales" activeStats
          // es statsPagados (montos por fecha de pago); en "Todos" es el registrado.
          const filteredType = getFilteredTransactionType();
          const entradas = filteredType === "salida" ? 0 : activeStats.totalEntradas;
          const salidas = filteredType === "entrada" ? 0 : activeStats.totalSalidas;
          const entradasCount = filteredType === "salida" ? 0 : activeStats.entradasCount;
          const salidasCount = filteredType === "entrada" ? 0 : activeStats.salidasCount;

          const summary = {
            entradas,
            salidas,
            balance: entradas - salidas,
            totalTransactions: entradasCount + salidasCount,
            entradasCount,
            salidasCount,
          };

          // En modo "Pagos reales": además del pagado (por fecha de pago), mostrar
          // el "Por pagar" = saldo pendiente de las TRANSACCIONES del rango.
          if (soloPagados) {
            const parseLocal = (s) => {
              if (!s) return null;
              const [y, m, d] = s.split("-").map(Number);
              return new Date(y, m - 1, d);
            };
            const rStart = parseLocal(filters.startDate);
            const rEnd = parseLocal(filters.endDate);
            if (rEnd) rEnd.setHours(23, 59, 59, 999);
            let pendEntradas = 0;
            let pendSalidas = 0;
            (transactions || []).forEach((t) => {
              if (rStart && rEnd) {
                const d = t.date?.toDate ? t.date.toDate() : new Date(t.date);
                if (isNaN(d.getTime()) || d < rStart || d > rEnd) return;
              }
              const amount = t.amount || 0;
              const paid = t.totalPaid || 0;
              const balance =
                t.balance !== undefined && t.balance !== null
                  ? t.balance
                  : amount - paid;
              const restante = Math.max(0, balance);
              if (t.type === "entrada") pendEntradas += restante;
              else if (t.type === "salida") pendSalidas += restante;
            });
            summary.entradasPorPagar = filteredType === "salida" ? 0 : pendEntradas;
            summary.salidasPorPagar = filteredType === "entrada" ? 0 : pendSalidas;
          }

          return (
            <SummaryCards
              summary={summary}
              currentMonthName={currentMonthName}
              montosPagados={soloPagados}
              soloTipo={disenoNuevo ? filteredType : null}
            />
          );
        })()}

        {activeStats && (
          <div data-ui="colores-base" className="space-y-6">

            {/* Tree Comparison Section - Comparativo por Árbol (Entrada vs Salida) */}
            <TreeComparisonSection
              stats={activeStats}
              currentMonthName={currentMonthName}
              calculateTreeComparison={calculateTreeComparison}
              formatCurrency={formatCurrency}
              formatCurrencyWithBadge={formatCurrencyWithBadge}
              subconcepts={subconcepts}
              generals={generals}
              providers={providers}
              soloPagados={false}
            />

            {/* Weekly Breakdown for Entradas - PRIMERO */}
            {(!getFilteredTransactionType() || getFilteredTransactionType() === 'entrada') && (
              <WeeklyBreakdownEntradas
                stats={activeStats}
                currentMonthName={currentMonthName}
                transactions={activeTx}
                generals={generals}
                concepts={concepts}
                subconcepts={subconcepts}
                providers={providers}
                filters={filters}
                currentDate={currentDate}
                formatCurrency={formatCurrency}
                getTreeBalanceByName={getTreeBalanceByName}
                isAmboTree={isAmboTree}
                soloPagados={false}
                montosPagados={soloPagados}
              />
            )}

            {/* Weekly Breakdown for Salidas - SEGUNDO */}
            {(!getFilteredTransactionType() || getFilteredTransactionType() === 'salida') && (
              <WeeklyBreakdownSalidas
                stats={activeStats}
                currentMonthName={currentMonthName}
                transactions={activeTx}
                generals={generals}
                concepts={concepts}
                subconcepts={subconcepts}
                providers={providers}
                filters={filters}
                currentDate={currentDate}
                formatCurrency={formatCurrency}
                getTreeBalanceByName={getTreeBalanceByName}
                isAmboTree={isAmboTree}
                soloPagados={false}
                montosPagados={soloPagados}
              />
            )}

            {/* Balance Breakdown (oculto temporalmente: SHOW_BALANCE_BREAKDOWN) */}
            {SHOW_BALANCE_BREAKDOWN &&
              (stats.carryoverBalance !== 0 ||
              stats.carryoverIncome !== 0 ||
              stats.currentPeriodBalance !== 0) && (
                <div className="bg-background rounded-lg border border-border p-6">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-foreground flex items-center">
                      <ChartBarIcon className="h-5 w-5 mr-2" />
                      Desglose de Balance
                    </h3>
                    {/* Estado del arrastre automático */}
                    <div className="flex items-center space-x-2">
                      {filters.startDate && (
                        <Button
                          onClick={calculateCarryoverManually}
                          disabled={calculatingCarryover}
                          variant="outline"
                          size="sm"
                          className="inline-flex items-center border-blue-500 text-blue-600 hover:bg-blue-50"
                        >
                          <ArrowPathIcon className={`h-4 w-4 mr-1 ${calculatingCarryover ? 'animate-spin' : ''}`} />
                          {calculatingCarryover ? 'Calculando...' : 'Calcular Arrastre'}
                        </Button>
                      )}
                      {carryoverStatus.calculated && (
                        <span className="text-xs text-green-600 flex items-center">
                          <CheckCircleIcon className="h-4 w-4 mr-1" />
                          Arrastre calculado automáticamente<br/>(cada 1° del mes a las 12:00 AM)
                        </span>
                      )}
                      {!carryoverStatus.calculated && (
                        <span className="text-xs text-blue-600 flex items-center">
                          <ClockIcon className="h-4 w-4 mr-1" />
                          Se calculará automáticamente el 1° del mes
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">


                    <div className="bg-lime-50 border border-lime-200 rounded-lg p-4">
                      <h4 className="font-medium text-lime-900">
                        Arrastre de Entradas
                      </h4>
                      <p className="text-2xl font-bold text-lime-600">
                        {(() => {
                          console.log(`🔍 Renderizando arrastre: stats.carryoverIncome=`, stats.carryoverIncome);
                          return formatCurrencyWithBadge(stats.carryoverIncome || 0);
                        })()}
                      </p>
                      <p className="text-sm text-lime-600">
                        Del mes anterior
                      </p>
                    </div>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <h4 className="font-medium text-blue-800">
                        Balance del Período
                      </h4>
                      <p
                        className={`text-2xl font-bold ${stats.currentPeriodBalance >= 0 ? "text-green-600" : "text-red-600"}`}
                      >
                        {formatCurrencyWithBadge(stats.currentPeriodBalance)}
                      </p>
                      <p className="text-sm text-blue-600">
                        Solo transacciones actuales
                      </p>
                    </div>


                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                      <h4 className="font-medium text-gray-800">Balance Total</h4>
                      <p
                        className={`text-2xl font-bold ${(() => {
                          // Calcular balance real sin gastos pendientes:
                          // Arrastre + Ingresos del período - Solo gastos PAGADOS del período
                          const gastosPagados = (stats.paymentStatusSalidas?.pagado?.amount || 0) + (stats.paymentStatusSalidas?.liquidado?.amount || 0);
                          const balanceSinPendientes = stats.carryoverIncome + stats.totalEntradas - gastosPagados;
                          console.log('🧮 Balance sin pendientes:', {
                            carryoverIncome: stats.carryoverIncome,
                            ingresosPeriodo: stats.totalEntradas,
                            gastosPagados,
                            balanceSinPendientes,
                            totalBalanceOriginal: stats.totalBalance
                          });
                          return balanceSinPendientes >= 0 ? "text-green-600" : "text-red-600";
                        })()}`}
                      >
                        {(() => {
                          // Calcular balance real sin gastos pendientes:
                          // Arrastre + Ingresos del período - Solo gastos PAGADOS del período
                          const gastosPagados = (stats.paymentStatusSalidas?.pagado?.amount || 0) + (stats.paymentStatusSalidas?.liquidado?.amount || 0);
                          const balanceSinPendientes = stats.carryoverIncome + stats.totalEntradas - gastosPagados;
                          return formatCurrencyWithBadge(balanceSinPendientes);
                        })()}
                      </p>
                      <p className="text-sm text-gray-600">Sin salidas pendientes</p>
                      <p className="text-xs text-gray-500 mt-1">
                        Considerando pendientes: {formatCurrencyWithBadge(stats.totalBalance)}
                      </p>
                    </div>
                    <button 
                      onClick={loadPendingSalidasTransactions}
                      className="bg-orange-50 border border-orange-200 rounded-lg p-4 hover:bg-orange-100 transition-colors cursor-pointer text-left w-full"
                    >
                      <h4 className="font-medium text-orange-800 flex items-center gap-2">
                        Salidas pendientes por cubrirse
                        <EyeIcon className="h-4 w-4" />
                      </h4>
                      <p
                        className={`text-2xl font-bold text-red-600`}
                      >
                        {(() => {
                          // Sumar gastos pendientes del período actual + meses anteriores
                          const pendientesActuales = stats.paymentStatusSalidas?.pendiente?.amount || 0;
                          const pendientesAnteriores = stats.paymentStatusSalidas?.pendienteAnterior?.carryover || 0;
                          const totalPendientes = pendientesActuales + pendientesAnteriores;
                          console.log('💰 Calculando salidas pendientes totales:', {
                            pendientesActuales,
                            pendientesAnteriores,
                            totalPendientes,
                            carryoverBalance: stats.carryoverBalance
                          });
                          return formatCurrencyWithBadge(-Math.abs(totalPendientes));
                        })()}
                      </p>
                      <p className="text-sm text-orange-600">
                        Todos los pendientes
                      </p>
                    </button>
                  </div>


                </div>
              )}
          </div>
        )}

        {/* Payment Status (for salidas) — sin sentido en modo Pagos reales */}
        {!soloPagados && stats && getFilteredTransactionType() === 'salida' && stats.salidasCount > 0 && (
          <div className="bg-background rounded-lg border border-border p-6">
            <h3 className="text-lg font-semibold text-foreground flex items-center mb-4">
              <ClockIcon className="h-5 w-5 mr-2" />
              Estado de Salidas
              <button
                onClick={() => setShowPaymentStatusInfo(true)}
                className="ml-2 p-1 rounded-full hover:bg-blue-50 transition-colors"
                title="Información sobre el estado de pagos"
              >
                <QuestionMarkCircleIcon className="h-6 w-6 text-blue-500 hover:text-blue-600" />
              </button>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-green-800">Pagados totalmente</h4>
                </div>
                <p className="text-2xl font-bold text-green-600 mb-2">
                  {stats.paymentStatusSalidas.pagado.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusSalidas.pagado.count > 0 
                    ? `${stats.paymentStatusSalidas.pagado.count} transacciones cubiertas`
                    : 'Sin transacciones pagadas'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-green-700">Monto pagado:</span>
                    <span className="font-semibold text-green-600">
                      {formatCurrency(stats.paymentStatusSalidas.pagado.amount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-yellow-800">Parcialmente pagados</h4>
                </div>
                <p className="text-2xl font-bold text-yellow-600 mb-2">
                  {stats.paymentStatusSalidas.parcial.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusSalidas.parcial.count > 0 
                    ? `${stats.paymentStatusSalidas.parcial.count} transacciones parciales`
                    : 'Sin pagos parciales'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-yellow-700">Monto pagado:</span>
                    <span className="font-semibold text-blue-600">
                      {formatCurrency(stats.paymentStatusSalidas.parcial.amount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-yellow-700">Saldo por cubrir:</span>
                    <span className="font-semibold text-orange-600">
                      {formatCurrency(stats.paymentStatusSalidas.parcial.balance || 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-red-800">Pendientes por pagar</h4>
                </div>
                <p className="text-2xl font-bold text-red-600 mb-2">
                  {stats.paymentStatusSalidas.pendiente.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusSalidas.pendiente.count > 0 
                    ? `${stats.paymentStatusSalidas.pendiente.count} transacciones sin cubrir`
                    : 'Sin pendientes'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-red-700">Saldo por cubrir:</span>
                    <span className="font-semibold text-orange-600">
                      {formatCurrency(stats.paymentStatusSalidas.pendiente.balance || 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-purple-800">Pendientes anteriores</h4>
                </div>
                <p className="text-2xl font-bold text-purple-600 mb-2">
                  {stats.paymentStatusSalidas.pendienteAnterior.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusSalidas.pendienteAnterior.count > 0 
                    ? `${stats.paymentStatusSalidas.pendienteAnterior.count} transacciones no cubiertas`
                    : 'Sin pendientes'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-purple-700">Por pagar:</span>
                    <span className="font-semibold text-purple-600">
                      {formatCurrency(stats.paymentStatusSalidas.pendienteAnterior.carryover)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Payment Status (for entradas) — sin sentido en modo Pagos reales */}
        {!soloPagados && stats && getFilteredTransactionType() === 'entrada' && stats.entradasCount > 0 && (
          <div className="bg-background rounded-lg border border-border p-6">
            <h3 className="text-lg font-semibold text-foreground flex items-center mb-4">
              <ClockIcon className="h-5 w-5 mr-2" />
              Estado de Entradas
              <button
                onClick={() => setShowPaymentStatusInfo(true)}
                className="ml-2 p-1 rounded-full hover:bg-blue-50 transition-colors"
                title="Información sobre el estado de pagos"
              >
                <QuestionMarkCircleIcon className="h-6 w-6 text-blue-500 hover:text-blue-600" />
              </button>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-green-800">Cubiertos totalmente</h4>
                </div>
                <p className="text-2xl font-bold text-green-600 mb-2">
                  {stats.paymentStatusEntradas.pagado.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusEntradas.pagado.count > 0 
                    ? `${stats.paymentStatusEntradas.pagado.count} transacciones cubiertas`
                    : 'Sin transacciones recibidas'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-green-700">Monto recibido:</span>
                    <span className="font-semibold text-green-600">
                      {formatCurrency(stats.paymentStatusEntradas.pagado.amount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-yellow-800">Parcialmente cubiertos</h4>
                </div>
                <p className="text-2xl font-bold text-yellow-600 mb-2">
                  {stats.paymentStatusEntradas.parcial.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusEntradas.parcial.count > 0 
                    ? `${stats.paymentStatusEntradas.parcial.count} transacciones parciales`
                    : 'Sin cobros parciales'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-yellow-700">Monto recibido:</span>
                    <span className="font-semibold text-blue-600">
                      {formatCurrency(stats.paymentStatusEntradas.parcial.amount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-yellow-700">Saldo por recibir:</span>
                    <span className="font-semibold text-orange-600">
                      {formatCurrency(stats.paymentStatusEntradas.parcial.balance || 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-red-800">Pendientes por cubrir</h4>
                </div>
                <p className="text-2xl font-bold text-red-600 mb-2">
                  {stats.paymentStatusEntradas.pendiente.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusEntradas.pendiente.count > 0 
                    ? `${stats.paymentStatusEntradas.pendiente.count} transacciones sin cubrir`
                    : 'Sin pendientes'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-red-700">Saldo por recibir:</span>
                    <span className="font-semibold text-orange-600">
                      {formatCurrency(stats.paymentStatusEntradas.pendiente.balance || 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-purple-800">Pendientes anteriores</h4>
                </div>
                <p className="text-2xl font-bold text-purple-600 mb-2">
                  {stats.paymentStatusEntradas.pendienteAnterior.count}
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  {stats.paymentStatusEntradas.pendienteAnterior.count > 0 
                    ? `${stats.paymentStatusEntradas.pendienteAnterior.count} transacciones no cubiertas`
                    : 'Sin pendientes'}
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-purple-700">Por cobrar:</span>
                    <span className="font-semibold text-purple-600">
                      {formatCurrency(stats.paymentStatusEntradas.pendienteAnterior.carryover)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Leyenda para porcentajes cuando se incluyen ingresos */}
        {showIncomeInBreakdown && (
          <div data-ui="colores-base" className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-blue-400" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-medium text-blue-800">
                  Interpretación de porcentajes
                </h4>
                <div className="mt-2 text-sm text-blue-700">
                  <p className="flex items-center">
                    • Los porcentajes en <span className="text-red-600 font-semibold mx-1">rojo</span>
                    con <ArrowDownIcon className="h-4 w-4 mx-1 text-red-600" /> representan el % del total de salidas
                  </p>
                  <p className="flex items-center mt-1">
                    • Los porcentajes en <span className="text-green-600 font-semibold mx-1">verde</span>
                    con <ArrowUpIcon className="h-4 w-4 mx-1 text-green-600" /> representan el % del total de entradas
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* General Breakdown */}
        {activeStats && getFilteredTransactionType() && Object.keys(activeStats.generalBreakdown).length > 0 &&
          Object.entries(activeStats.generalBreakdown).some(([general, data]) => 
            getFilteredTransactionType() === 'entrada' ? (data.entradas > 0 || data.pendingEntradas > 0) : (data.salidas > 0 || data.pendingSalidas > 0)
          ) && (
            <div data-ui="colores-base" className="bg-background rounded-lg border border-border p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-foreground">
                  Desglose por Categoría General
                </h3>
                <p className="text-sm text-muted-foreground italic">
                  Solo período: {currentMonthName}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{width: '200px', minWidth: '200px'}}>
                        Categoría General
                      </th>
                      {showIncomeInBreakdown && (
                        <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                          Ingreso
                        </th>
                      )}
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {soloPagados ? "Monto pagado" : "Monto"}
                      </th>
                      {!soloPagados && (
                        <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                          Pagado
                        </th>
                      )}
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Por Pagar
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Cantidad
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {getFilteredTransactionType() === 'entrada' ? "% de Entradas" : "% de Salidas"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background divide-y divide-border">
                    {Object.entries(activeStats.generalBreakdown)
                      .filter(([general, data]) => 
                        getFilteredTransactionType() === 'entrada' ? (data.entradas > 0 || data.pendingEntradas > 0) : (data.salidas > 0 || data.pendingSalidas > 0)
                      )
                      .map(([general, data]) => (
                        <tr key={general}>
                          <td className="px-6 py-4 text-sm font-medium text-foreground" style={{width: '200px', minWidth: '200px'}}>
                            <button
                              onClick={() => openBreakdownDetail("general", general)}
                              title="Ver transacciones de la categoría general"
                              className="inline-flex items-center gap-1.5 max-w-full px-2 py-1 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 hover:text-blue-900 font-medium transition-colors cursor-pointer border border-blue-300"
                            >
                              <EyeIcon className="h-3.5 w-3.5 flex-shrink-0" />
                              <span className="truncate">{general}</span>
                            </button>
                          </td>
                          {showIncomeInBreakdown && (
                            <td className={`px-6 py-4 whitespace-nowrap text-sm ${data.entradas === 0 ? 'text-foreground' : 'text-green-600'
                              }`}>
                              {formatCurrency(data.entradas)}
                            </td>
                          )}
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${
                            getFilteredTransactionType() === 'entrada' 
                              ? (data.entradas === 0 ? 'text-foreground' : 'text-green-600')
                              : (data.salidas === 0 ? 'text-foreground' : 'text-red-600')
                            }`}>
                            {getFilteredTransactionType() === 'entrada' 
                              ? formatCurrency(data.entradas) 
                              : formatCurrency(data.salidas)
                            }
                          </td>
                          {!soloPagados && (
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600">
                              {getFilteredTransactionType() === 'entrada'
                                ? formatCurrency(data.paidEntradas || 0)
                                : formatCurrency(data.paidSalidas || 0)
                              }
                            </td>
                          )}
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-orange-600">
                            {getFilteredTransactionType() === 'entrada'
                              ? formatCurrency(data.pendingEntradas || 0)
                              : formatCurrency(data.pendingSalidas || 0)
                            }
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                            {data.count}
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                            getFilteredTransactionType() === 'entrada' ? 'text-green-600' : 'text-red-600'
                            }`}>
                            {getFilteredTransactionType() === 'entrada'
                              ? formatPercentage(data.entradas, activeStats.totalEntradas)
                              : formatPercentage(data.salidas, activeStats.totalSalidas)
                            }
                          </td>
                        </tr>
                      )
                      )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        {/* Concept Breakdown */}
        {activeStats && getFilteredTransactionType() && Object.keys(activeStats.conceptBreakdown).length > 0 &&
          Object.entries(activeStats.conceptBreakdown).some(([concept, data]) => 
            getFilteredTransactionType() === 'entrada' ? (data.entradas > 0 || data.pendingEntradas > 0) : (data.salidas > 0 || data.pendingSalidas > 0)
          ) && (
            <div data-ui="colores-base" className="bg-background rounded-lg border border-border p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-foreground">
                  Desglose por Concepto
                </h3>
                <p className="text-sm text-muted-foreground italic">
                  Solo período: {currentMonthName}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{width: '200px', minWidth: '200px'}}>
                        Concepto
                      </th>
                      {showIncomeInBreakdown && (
                        <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                          Ingreso
                        </th>
                      )}
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {soloPagados ? "Monto pagado" : "Monto"}
                      </th>
                      {!soloPagados && (
                        <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                          Pagado
                        </th>
                      )}
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Por Pagar
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Cantidad
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {getFilteredTransactionType() === 'entrada' ? "% de Entradas" : "% de Salidas"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background divide-y divide-border">
                    {Object.entries(activeStats.conceptBreakdown)
                      .filter(([concept, data]) => 
                        getFilteredTransactionType() === 'entrada' ? (data.entradas > 0 || data.pendingEntradas > 0) : (data.salidas > 0 || data.pendingSalidas > 0)
                      )
                      .map(([concept, data]) => (
                        <tr key={concept}>
                          <td className="px-6 py-4 text-sm font-medium text-foreground" style={{width: '200px', minWidth: '200px'}}>
                            <button
                              onClick={() => openBreakdownDetail("concepto", concept)}
                              title="Ver transacciones del concepto"
                              className="inline-flex items-center gap-1.5 max-w-full px-2 py-1 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 hover:text-blue-900 font-medium transition-colors cursor-pointer border border-blue-300"
                            >
                              <EyeIcon className="h-3.5 w-3.5 flex-shrink-0" />
                              <span className="truncate">{concept}</span>
                            </button>
                          </td>
                          {showIncomeInBreakdown && (
                            <td className={`px-6 py-4 whitespace-nowrap text-sm ${data.entradas === 0 ? 'text-foreground' : 'text-green-600'
                              }`}>
                              {formatCurrency(data.entradas)}
                            </td>
                          )}
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${
                            getFilteredTransactionType() === 'entrada' 
                              ? (data.entradas === 0 ? 'text-foreground' : 'text-green-600')
                              : (data.salidas === 0 ? 'text-foreground' : 'text-red-600')
                            }`}>
                            {getFilteredTransactionType() === 'entrada' 
                              ? formatCurrency(data.entradas) 
                              : formatCurrency(data.salidas)
                            }
                          </td>
                          {!soloPagados && (
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600">
                              {getFilteredTransactionType() === 'entrada'
                                ? formatCurrency(data.paidEntradas || 0)
                                : formatCurrency(data.paidSalidas || 0)
                              }
                            </td>
                          )}
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-orange-600">
                            {getFilteredTransactionType() === 'entrada'
                              ? formatCurrency(data.pendingEntradas || 0)
                              : formatCurrency(data.pendingSalidas || 0)
                            }
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                            {data.count}
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                            getFilteredTransactionType() === 'entrada' ? 'text-green-600' : 'text-red-600'
                            }`}>
                            {getFilteredTransactionType() === 'entrada'
                              ? formatPercentage(data.entradas, activeStats.totalEntradas)
                              : formatPercentage(data.salidas, activeStats.totalSalidas)
                            }
                          </td>
                        </tr>
                      )
                      )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        {/* Subconcept Breakdown */}
        {activeStats && getFilteredTransactionType() && Object.keys(activeStats.subconceptBreakdown).length > 0 &&
          Object.entries(activeStats.subconceptBreakdown).some(([subconcept, data]) => 
            getFilteredTransactionType() === 'entrada' ? (data.entradas > 0 || data.pendingEntradas > 0) : (data.salidas > 0 || data.pendingSalidas > 0)
          ) && (
            <div data-ui="colores-base" className="bg-background rounded-lg border border-border p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-foreground">
                  Desglose por Subconcepto
                </h3>
                <p className="text-sm text-muted-foreground italic">
                  Solo período: {currentMonthName}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{width: '200px', minWidth: '200px'}}>
                        Subconcepto
                      </th>
                      {showIncomeInBreakdown && (
                        <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                          Ingreso
                        </th>
                      )}
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {soloPagados ? "Monto pagado" : "Monto"}
                      </th>
                      {!soloPagados && (
                        <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                          Pagado
                        </th>
                      )}
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Por Pagar
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Cantidad
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {getFilteredTransactionType() === 'entrada' ? "% de Entradas" : "% de Salidas"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background divide-y divide-border">
                    {Object.entries(activeStats.subconceptBreakdown)
                      .filter(([subconcept, data]) => 
                        getFilteredTransactionType() === 'entrada' ? (data.entradas > 0 || data.pendingEntradas > 0) : (data.salidas > 0 || data.pendingSalidas > 0)
                      )
                      .map(([subconcept, data]) => (
                        <tr key={subconcept}>
                          <td className="px-6 py-4 text-sm font-medium text-foreground" style={{width: '200px', minWidth: '200px'}}>
                            <button
                              onClick={() => openBreakdownDetail("subconcepto", subconcept)}
                              title="Ver transacciones del subconcepto"
                              className="inline-flex items-center gap-1.5 max-w-full px-2 py-1 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 hover:text-blue-900 font-medium transition-colors cursor-pointer border border-blue-300"
                            >
                              <EyeIcon className="h-3.5 w-3.5 flex-shrink-0" />
                              <span className="truncate">{subconcept}</span>
                            </button>
                          </td>
                          {showIncomeInBreakdown && (
                            <td className={`px-6 py-4 whitespace-nowrap text-sm ${data.entradas === 0 ? 'text-foreground' : 'text-green-600'
                              }`}>
                              {formatCurrency(data.entradas)}
                            </td>
                          )}
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${
                            getFilteredTransactionType() === 'entrada' 
                              ? (data.entradas === 0 ? 'text-foreground' : 'text-green-600')
                              : (data.salidas === 0 ? 'text-foreground' : 'text-red-600')
                            }`}>
                            {getFilteredTransactionType() === 'entrada' 
                              ? formatCurrency(data.entradas) 
                              : formatCurrency(data.salidas)
                            }
                          </td>
                          {!soloPagados && (
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600">
                              {getFilteredTransactionType() === 'entrada'
                                ? formatCurrency(data.paidEntradas || 0)
                                : formatCurrency(data.paidSalidas || 0)
                              }
                            </td>
                          )}
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-orange-600">
                            {getFilteredTransactionType() === 'entrada'
                              ? formatCurrency(data.pendingEntradas || 0)
                              : formatCurrency(data.pendingSalidas || 0)
                            }
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                            {data.count}
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                            getFilteredTransactionType() === 'entrada' ? 'text-green-600' : 'text-red-600'
                            }`}>
                            {getFilteredTransactionType() === 'entrada'
                              ? formatPercentage(data.entradas, activeStats.totalEntradas)
                              : formatPercentage(data.salidas, activeStats.totalSalidas)
                            }
                          </td>
                        </tr>
                      )
                      )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        {/* Modal de Detalle de Subconcepto */}
        {selectedBreakdownDetail && (() => {
          const rows = selectedBreakdownDetail.transactions || [];
          const isEntrada = selectedBreakdownDetail.type === "entrada";
          const levelLabel =
            selectedBreakdownDetail.level === "general"
              ? "Categoría General"
              : selectedBreakdownDetail.level === "concepto"
              ? "Concepto"
              : "Subconcepto";
          const montoDe = (t) => t.amount || 0;
          const pagadoDe = (t) => t.totalPaid || 0;
          const porPagarDe = (t) => {
            const bal =
              t.balance !== undefined && t.balance !== null
                ? t.balance
                : (t.amount || 0) - (t.totalPaid || 0);
            return Math.max(0, bal);
          };
          const totMonto = rows.reduce((s, t) => s + montoDe(t), 0);
          const totPagado = rows.reduce((s, t) => s + pagadoDe(t), 0);
          const totPorPagar = rows.reduce((s, t) => s + porPagarDe(t), 0);
          const providerName = (t) =>
            t.providerName ||
            providers.find((p) => p.id === t.providerId)?.name ||
            "N/A";

          // Columnas de contexto según el nivel: en General se muestran Concepto y
          // Subconcepto; en Concepto se muestra Subconcepto (para no perder al usuario).
          const conMap = Object.fromEntries(concepts.map((c) => [c.id, c.name]));
          const subMap = Object.fromEntries(subconcepts.map((s) => [s.id, s.name]));
          const showConcepto = selectedBreakdownDetail.level === "general";
          const showSubconcepto =
            selectedBreakdownDetail.level === "general" ||
            selectedBreakdownDetail.level === "concepto";

          // En modo Pagos reales las filas son pagos: se cuenta la "historia" completa
          // (fecha de pago, de X · falta Y, fecha origen y estado de la transacción origen)
          // y sobran las columnas Pagado/Por Pagar.
          const showOrigin = rows.some((t) => t.isPayment);
          const fmtDate = (d) => {
            if (!d) return "-";
            const dt = d?.toDate ? d.toDate() : new Date(d);
            return isNaN(dt.getTime())
              ? "-"
              : dt.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
          };
          const estadoInfo = (s) => {
            const st = (s || "pendiente").toLowerCase();
            if (st === "pagado" || st === "liquidado")
              return { label: "Pagado", cls: "bg-green-100 text-green-800" };
            if (st === "parcial")
              return { label: "Parcial", cls: "bg-amber-100 text-amber-800" };
            return { label: "Pendiente", cls: "bg-gray-100 text-gray-700" };
          };

          return (
            <div data-ui="colores-base" className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={() => setSelectedBreakdownDetail(null)}
              />
              <div className="relative bg-white rounded-xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-hidden">
                <div
                  data-ui="encabezado-modal"
                  data-tipo={isEntrada ? "entrada" : "salida"}
                  className={`px-6 py-4 rounded-t-xl bg-gradient-to-r ${
                    isEntrada
                      ? "from-green-600 to-emerald-700"
                      : "from-red-500 to-red-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-bold text-white">
                        Detalle de {levelLabel}
                      </h3>
                      <p className="text-white/90 text-sm mt-0.5">
                        {selectedBreakdownDetail.name} • {reportPeriodLabel}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedBreakdownDetail(null)}
                      className="p-1 rounded-lg hover:bg-white/20 transition-colors"
                    >
                      <XMarkIcon className="h-6 w-6 text-white" />
                    </button>
                  </div>
                </div>

                <div
                  className="overflow-y-auto"
                  style={{ maxHeight: "calc(90vh - 160px)" }}
                >
                  <div className="px-6 py-4">
                    {rows.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-100 sticky top-0">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                {showOrigin ? "Fecha de pago" : "Fecha"}
                              </th>
                              {showConcepto && (
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                  Concepto
                                </th>
                              )}
                              {showSubconcepto && (
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                  Subconcepto
                                </th>
                              )}
                              <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                                {showOrigin ? "Monto pagado" : "Monto"}
                              </th>
                              {showOrigin && (
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                  Fecha origen
                                </th>
                              )}
                              {!showOrigin && (
                                <>
                                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                                    Pagado
                                  </th>
                                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                                    Por Pagar
                                  </th>
                                </>
                              )}
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                Descripción
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                Proveedor
                              </th>
                              {showOrigin && (
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                                  Estado
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {rows
                              .slice()
                              .sort((a, b) => {
                                const da = a.date?.toDate
                                  ? a.date.toDate()
                                  : new Date(a.date);
                                const db = b.date?.toDate
                                  ? b.date.toDate()
                                  : new Date(b.date);
                                return db - da;
                              })
                              .map((t, i) => {
                                const d = t.date?.toDate
                                  ? t.date.toDate()
                                  : new Date(t.date);
                                return (
                                  <tr key={t.id || i} className="hover:bg-gray-50">
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                      {d.toLocaleDateString("es-MX", {
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                      })}
                                    </td>
                                    {showConcepto && (
                                      <td className="px-4 py-3 text-sm text-gray-900">
                                        {conMap[t.conceptId] || "—"}
                                      </td>
                                    )}
                                    {showSubconcepto && (
                                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                        {subMap[t.subconceptId] || "—"}
                                      </td>
                                    )}
                                    <td
                                      className={`px-4 py-3 whitespace-nowrap text-sm text-right font-semibold ${
                                        isEntrada ? "text-green-600" : "text-red-600"
                                      }`}
                                    >
                                      {formatCurrency(montoDe(t))}
                                      {t.isPayment && (
                                        <div className="text-xs font-normal text-gray-500 mt-0.5">
                                          de {formatCurrency(t.parentAmount || 0)}
                                          {t.parentBalance > 0 && (
                                            <span className="text-amber-600"> · falta {formatCurrency(t.parentBalance)}</span>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                    {showOrigin ? (
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                        {fmtDate(t.parentDate)}
                                      </td>
                                    ) : (
                                      <>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-blue-600">
                                          {formatCurrency(pagadoDe(t))}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-orange-600">
                                          {formatCurrency(porPagarDe(t))}
                                        </td>
                                      </>
                                    )}
                                    <td
                                      className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate"
                                      title={t.description || "Sin descripción"}
                                    >
                                      {t.description || "Sin descripción"}
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                      {providerName(t)}
                                    </td>
                                    {showOrigin && (
                                      <td className="px-4 py-3 whitespace-nowrap text-sm">
                                        {(() => {
                                          const est = estadoInfo(t.parentStatus);
                                          return (
                                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${est.cls}`}>
                                              {est.label}
                                            </span>
                                          );
                                        })()}
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                              <td className="px-4 py-3 text-sm text-gray-800">
                                Totales
                              </td>
                              {showConcepto && <td className="px-4 py-3"></td>}
                              {showSubconcepto && <td className="px-4 py-3"></td>}
                              <td
                                className={`px-4 py-3 text-sm text-right ${
                                  isEntrada ? "text-green-700" : "text-red-700"
                                }`}
                              >
                                {formatCurrency(totMonto)}
                              </td>
                              {showOrigin ? (
                                <td className="px-4 py-3"></td>
                              ) : (
                                <>
                                  <td className="px-4 py-3 text-sm text-right text-blue-700">
                                    {formatCurrency(totPagado)}
                                  </td>
                                  <td className="px-4 py-3 text-sm text-right text-orange-700">
                                    {formatCurrency(totPorPagar)}
                                  </td>
                                </>
                              )}
                              <td className="px-4 py-3"></td>
                              <td className="px-4 py-3"></td>
                              {showOrigin && <td className="px-4 py-3"></td>}
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <p className="text-sm">
                          No hay transacciones en este subconcepto para el período
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 rounded-b-xl">
                  <div className="text-xs text-gray-600 text-center">
                    Mostrando <strong>{rows.length}</strong> transacciones •{" "}
                    {selectedBreakdownDetail.name}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Provider Breakdown (entradas o salidas según el tipo filtrado) */}
        {activeStats && getFilteredTransactionType() && Object.keys(activeStats.providerBreakdown).length > 0 && (
          <div data-ui="colores-base" className="bg-background rounded-lg border border-border p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-foreground">
                Desglose por Proveedor
              </h3>
              <p className="text-sm text-muted-foreground italic">
                Solo período: {currentMonthName}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{width: '200px', minWidth: '200px'}}>
                      Proveedor
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Monto
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Pagado
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Por Pagar
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Transacciones
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      {getFilteredTransactionType() === 'entrada' ? '% de Entradas' : '% de Salidas'}
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-background divide-y divide-border">
                  {Object.entries(activeStats.providerBreakdown).map(
                    ([provider, data]) => {
                      const isEntrada = getFilteredTransactionType() === 'entrada';
                      return (
                      <tr key={provider}>
                        <td className="px-6 py-4 text-sm font-medium text-foreground" style={{width: '200px', minWidth: '200px'}}>
                          <div className="truncate">{provider}</div>
                        </td>
                        <td className={`px-6 py-4 whitespace-nowrap text-sm ${isEntrada ? 'text-green-600' : 'text-red-600'}`}>
                          {formatCurrency(data.amount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600">
                          {formatCurrency(data.amount - (data.pendingAmount || 0))}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-orange-600">
                          {formatCurrency(data.pendingAmount || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                          {data.count}
                        </td>
                        <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${isEntrada ? 'text-green-600' : 'text-red-600'}`}>
                          {formatPercentage(data.amount, isEntrada ? activeStats.totalEntradas : activeStats.totalSalidas)}
                        </td>
                      </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Division Breakdown (for salidas) - OCULTO POR AHORA */}
        {/* {stats && stats.divisionBreakdown && Object.keys(stats.divisionBreakdown).length > 0 && (
          <div className="bg-background rounded-lg border border-border p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-foreground">
                Desglose por División (Salidas)
              </h3>
              <p className="text-sm text-muted-foreground italic">
                Solo período: {currentMonthName}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      División
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Monto Total
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Saldo Pendiente
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Transacciones
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      % de Salidas
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-background divide-y divide-border">
                  {Object.entries(stats.divisionBreakdown).map(
                    ([division, data]) => (
                      <tr key={division}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                          {division}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-foreground">
                          {formatCurrency(data.amount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600">
                          {formatCurrency(data.pendingAmount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                          {data.count}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600 font-medium">
                          {formatPercentage(data.amount, stats.totalSalidas)}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )} */}

        {/* Loading State */}
        {loading && (
          <div className="bg-background rounded-lg border border-border p-6">
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <span className="ml-2 text-muted-foreground">
                Generando reporte...
              </span>
            </div>
          </div>
        )}

        {/* No Data State */}
        {!loading && stats && (stats.entradasCount + stats.salidasCount) === 0 && (
          <div className="bg-background rounded-lg border border-border p-6">
            <div className="border-2 border-dashed border-border rounded-lg h-32 flex items-center justify-center">
              <div className="text-center">
                <DocumentTextIcon className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
                <p className="text-muted-foreground">
                  No se encontraron transacciones con los filtros seleccionados
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Carryover Transactions Side Panel */}
      {/* Payment Status Info Modal */}
      {showPaymentStatusInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowPaymentStatusInfo(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div data-ui="encabezado-modal" data-tipo="generico" className="bg-gradient-to-r from-blue-500 to-blue-600 px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div data-ui="icono-encabezado" className="p-2 bg-white/20 rounded-lg">
                    <QuestionMarkCircleIcon className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">
                      ¿Cómo interpretar el Estado de {getFilteredTransactionType() === 'entrada' ? 'Entradas' : 'Salidas'}?
                    </h3>
                    <p className="text-blue-100 text-sm mt-0.5">
                      {currentMonthName}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowPaymentStatusInfo(false)}
                  className="p-1 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <XMarkIcon className="h-6 w-6 text-white" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="px-6 py-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <p className="text-gray-700 mb-6 leading-relaxed">
                A continuación se muestra el detalle de los movimientos del mes de <span className="font-semibold">{currentMonthName}</span>, donde podrás visualizar el estado de las transacciones según su nivel de cobertura:
              </p>

              <div className="space-y-4">
                {/* Tarjeta Verde */}
                <div className="bg-green-50 border-l-4 border-green-500 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0">
                      <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center">
                        <CheckCircleIcon className="h-6 w-6 text-white" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <h4 className="text-green-900 font-semibold text-lg mb-1">
                        Cubiertos totalmente
                      </h4>
                      <p className="text-green-800 text-sm leading-relaxed">
                        Transacciones que se han cubierto en su totalidad. Estos movimientos están completamente pagados y no requieren seguimiento adicional.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tarjeta Amarilla */}
                <div className="bg-yellow-50 border-l-4 border-yellow-500 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0">
                      <div className="w-10 h-10 bg-yellow-500 rounded-full flex items-center justify-center">
                        <ClockIcon className="h-6 w-6 text-white" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <h4 className="text-yellow-900 font-semibold text-lg mb-1">
                        Parcialmente cubiertos
                      </h4>
                      <p className="text-yellow-800 text-sm leading-relaxed">
                        Transacciones que han recibido pagos parciales. Aún existe un saldo pendiente por cubrir. Es importante dar seguimiento a estos movimientos.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tarjeta Roja */}
                <div className="bg-red-50 border-l-4 border-red-500 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0">
                      <div className="w-10 h-10 bg-red-500 rounded-full flex items-center justify-center">
                        <XMarkIcon className="h-6 w-6 text-white" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <h4 className="text-red-900 font-semibold text-lg mb-1">
                        Pendientes por cubrir
                      </h4>
                      <p className="text-red-800 text-sm leading-relaxed">
                        Transacciones del mes actual a las cuales no se ha realizado ningún pago. Requieren atención inmediata para su cobertura.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tarjeta Morada */}
                <div className="bg-purple-50 border-l-4 border-purple-500 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0">
                      <div className="w-10 h-10 bg-purple-500 rounded-full flex items-center justify-center">
                        <ArrowPathIcon className="h-6 w-6 text-white" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <h4 className="text-purple-900 font-semibold text-lg mb-1">
                        Pendientes anteriores
                      </h4>
                      <p className="text-purple-800 text-sm leading-relaxed">
                        Transacciones de meses anteriores que no se han cubierto en su totalidad. Esto incluye tanto pagos parciales como movimientos sin ningún pago. Estas deudas se arrastran al mes actual.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Nota adicional */}
              <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start space-x-3">
                  <svg className="h-5 w-5 text-blue-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                  </svg>
                  <div className="flex-1">
                    <h4 className="text-blue-900 font-medium text-sm mb-1">Nota importante</h4>
                    <p className="text-blue-800 text-sm leading-relaxed">
                      Los montos mostrados reflejan el estado actual de las transacciones. Los saldos pendientes se actualizan automáticamente conforme se registran los pagos en el sistema.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Transacciones de Árbol Mixto */}
      {selectedTreeTransactions && (() => {
        const modalWeekYearNumber =
          selectedTreeTransactions.isoWeekNumber ??
          stats?.weeklyBreakdown?.weeks?.[
            selectedTreeTransactions.weekInfo?.weekIndex
          ]?.weekNumber ??
          selectedTreeTransactions.weekNumber;

        // Ordenar todas las transacciones cronológicamente usando createdAt (timestamp completo)
        const sortedTransactions = [...selectedTreeTransactions.transactions].sort((a, b) => {
          // Prioridad 1: Usar createdAt si está disponible (tiene timestamp completo)
          if (a.createdAt && b.createdAt) {
            const timeA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt);
            const timeB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt);
            return timeA - timeB;
          }
          // Prioridad 2: Usar date si createdAt no está disponible
          const dateA = a.date?.toDate ? a.date.toDate() : new Date(a.date);
          const dateB = b.date?.toDate ? b.date.toDate() : new Date(b.date);
          const dateDiff = dateA - dateB;
          
          // Si las fechas son iguales, ordenar por ID (orden de creación)
          if (dateDiff === 0) {
            return (a.id || '').localeCompare(b.id || '');
          }
          return dateDiff;
        });
        
        // Calcular saldo acumulado para cada transacción
        let runningBalance = 0;
        const transactionsWithBalance = sortedTransactions.map(transaction => {
          const amount = transaction.amount || 0;
          if (transaction.type === 'entrada') {
            runningBalance += amount;
          } else if (transaction.type === 'salida') {
            runningBalance -= amount;
          }
          return {
            ...transaction,
            runningBalance: runningBalance
          };
        });
        
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedTreeTransactions(null)} />
            <div className="relative bg-white rounded-xl shadow-2xl max-w-7xl w-full max-h-[90vh] overflow-hidden">
              <div className="bg-gradient-to-r from-purple-600 to-purple-800 px-6 py-4 rounded-t-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-white">
                      Detalle de Movimientos - Semana {modalWeekYearNumber}
                    </h3>
                    <p className="text-purple-100 text-sm mt-0.5">
                      {selectedTreeTransactions.weekInfo && (
                        <span className="mr-3">
                          📅 {selectedTreeTransactions.weekInfo.startDate} - {selectedTreeTransactions.weekInfo.endDate}
                        </span>
                      )}
                      {selectedTreeTransactions.generalName} / <strong>{selectedTreeTransactions.conceptName}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedTreeTransactions(null)}
                    className="p-1 rounded-lg hover:bg-white/20 transition-colors"
                  >
                    <XMarkIcon className="h-6 w-6 text-white" />
                  </button>
                </div>
              </div>

              <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
                <div className="grid grid-cols-4 gap-4">
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                    <div className="text-xs text-green-700 font-medium mb-1">Total Entradas</div>
                    <div className="text-lg font-bold text-green-600">
                      {formatCurrency(selectedTreeTransactions.entradas)}
                    </div>
                  </div>
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <div className="text-xs text-red-700 font-medium mb-1">Total Salidas</div>
                    <div className="text-lg font-bold text-red-600">
                      {formatCurrency(selectedTreeTransactions.salidas)}
                    </div>
                  </div>
                  <div className={`border-2 rounded-lg p-3 ${
                    selectedTreeTransactions.balance >= 0 
                      ? 'bg-blue-50 border-blue-300' 
                      : 'bg-orange-50 border-orange-300'
                  }`}>
                    <div className={`text-xs font-medium mb-1 ${
                      selectedTreeTransactions.balance >= 0 ? 'text-blue-700' : 'text-orange-700'
                    }`}>Saldo Final</div>
                    <div className={`text-lg font-bold ${
                      selectedTreeTransactions.balance >= 0 ? 'text-blue-600' : 'text-orange-600'
                    }`}>
                      {formatCurrency(Math.abs(selectedTreeTransactions.balance))}
                    </div>
                  </div>
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                    <div className="text-xs text-purple-700 font-medium mb-1">Movimientos</div>
                    <div className="text-lg font-bold text-purple-600">
                      {selectedTreeTransactions.transactions.length}
                    </div>
                  </div>
                </div>
              </div>

              <div className="overflow-y-auto" style={{ maxHeight: 'calc(90vh - 280px)' }}>
                <div className="px-6 py-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-100 sticky top-0">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Fecha Transacción
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Subconcepto
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Tipo
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Monto
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-blue-600 uppercase tracking-wider">
                            Saldo Acumulado
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Descripción
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Proveedor
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {transactionsWithBalance.map((transaction, index) => {
                          // Mostrar la fecha real de la transacción (date)
                          const transactionDate = transaction.date?.toDate ? transaction.date.toDate() : new Date(transaction.date);
                          // Obtener el timestamp de registro (createdAt) si está disponible
                          const createdDate = transaction.createdAt?.toDate 
                            ? transaction.createdAt.toDate() 
                            : null;
                          const subconcept = subconcepts.find(s => s.id === transaction.subconceptId);
                          
                          return (
                            <tr key={transaction.id || index} className="hover:bg-gray-50">
                              <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                <div className="font-medium">
                                  {transactionDate.toLocaleDateString('es-MX', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}
                                </div>
                                {createdDate && (
                                  <div className="text-xs text-gray-500" title="Hora de registro en sistema">
                                    {createdDate.toLocaleTimeString('es-MX', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      second: '2-digit'
                                    })}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-900">
                                <span className="font-medium">{subconcept?.name || 'Sin subconcepto'}</span>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-sm">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  transaction.type === 'entrada'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-red-100 text-red-800'
                                }`}>
                                  {transaction.type === 'entrada' ? (
                                    <ArrowUpIcon className="h-3 w-3 mr-1" />
                                  ) : (
                                    <ArrowDownIcon className="h-3 w-3 mr-1" />
                                  )}
                                  {transaction.type === 'entrada' ? 'Entrada' : 'Salida'}
                                </span>
                              </td>
                              <td className={`px-4 py-3 whitespace-nowrap text-sm text-right font-semibold ${
                                transaction.type === 'entrada' ? 'text-green-600' : 'text-red-600'
                              }`}>
                                {transaction.type === 'entrada' ? '+' : '-'}{formatCurrency(transaction.amount || 0)}
                              </td>
                              <td className={`px-4 py-3 whitespace-nowrap text-sm text-right font-bold ${
                                transaction.runningBalance >= 0 ? 'text-blue-600' : 'text-orange-600'
                              }`}>
                                <div className="flex items-center justify-end">
                                  {transaction.runningBalance >= 0 ? (
                                    <ArrowUpIcon className="h-4 w-4 mr-1" />
                                  ) : (
                                    <ArrowDownIcon className="h-4 w-4 mr-1" />
                                  )}
                                  {formatCurrency(Math.abs(transaction.runningBalance))}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate" title={transaction.description || 'Sin descripción'}>
                                {transaction.description || 'Sin descripción'}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                {transaction.providerName || 'Sin proveedor'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {transactionsWithBalance.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <p className="text-sm">No hay transacciones en este concepto</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 rounded-b-xl">
                <div className="text-xs text-gray-600 text-center">
                  Mostrando <strong>{transactionsWithBalance.length}</strong> transacciones de la Semana{" "}
                  {modalWeekYearNumber} • Ordenadas por fecha/hora de registro
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal de Balance de Árbol Mixto */}
      {selectedTreeBalance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedTreeBalance(null)} />
          <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full">
            <div className="bg-gradient-to-r from-purple-500 to-purple-600 px-6 py-4 rounded-t-xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Balance de Árbol Mixto
                  </h3>
                  <p className="text-purple-100 text-sm mt-0.5">
                    {currentMonthName}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedTreeBalance(null)}
                  className="p-1 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <XMarkIcon className="h-6 w-6 text-white" />
                </button>
              </div>
            </div>

            <div className="px-6 py-6">
              <div className="mb-4">
                <div className="text-sm text-gray-600 mb-1">Árbol completo</div>
                <div className="font-medium text-gray-900">
                  {selectedTreeBalance.generalName} / {selectedTreeBalance.conceptName} / <strong>{selectedTreeBalance.subconceptName}</strong>
                </div>
              </div>

              <div className="space-y-3">
                {/* Primera fila: Arrastre y Saldo al día */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Arrastre */}
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs text-purple-700 font-medium mb-1">Arrastre</div>
                        <div className="text-xs text-purple-600 mb-1.5">(Mes anterior)</div>
                        <div className={`text-xl font-bold ${
                          selectedTreeBalance.carryover >= 0 ? 'text-purple-600' : 'text-purple-700'
                        }`}>
                          {formatCurrency(selectedTreeBalance.carryover || 0)}
                        </div>
                      </div>
                      <div className="flex items-center">
                        {selectedTreeBalance.carryover >= 0 ? (
                          <svg className="w-6 h-6 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                          </svg>
                        ) : (
                          <svg className="w-6 h-6 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                          </svg>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Saldo al día */}
                  <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs text-orange-700 font-medium mb-1">Saldo al día</div>
                        <div className="text-xs text-orange-600 mb-1.5">(Hasta hoy)</div>
                        <div className={`text-xl font-bold ${
                          selectedTreeBalance.todayBalance >= 0 ? 'text-orange-600' : 'text-orange-700'
                        }`}>
                          {formatCurrency(selectedTreeBalance.todayBalance || 0)}
                        </div>
                      </div>
                      <div className="flex items-center">
                        {selectedTreeBalance.todayBalance >= 0 ? (
                          <svg className="w-6 h-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                          </svg>
                        ) : (
                          <svg className="w-6 h-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                          </svg>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Segunda fila: Entradas, Salidas y Saldo */}
                <div className="grid grid-cols-3 gap-3">
                  {/* Entradas */}
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="w-full">
                        <div className="text-xs text-green-700 font-medium mb-1">Entradas</div>
                        <div className="text-xs text-green-600 mb-1.5">(Mes consultado)</div>
                        <div className="text-lg font-bold text-green-600">
                          {formatCurrency(selectedTreeBalance.entradas)}
                        </div>
                      </div>
                      <ArrowUpIcon className="h-5 w-5 text-green-500 flex-shrink-0 ml-2" />
                    </div>
                  </div>

                  {/* Salidas */}
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="w-full">
                        <div className="text-xs text-red-700 font-medium mb-1">Salidas</div>
                        <div className="text-xs text-red-600 mb-1.5">(Mes consultado)</div>
                        <div className="text-lg font-bold text-red-600">
                          {formatCurrency(selectedTreeBalance.salidas)}
                        </div>
                      </div>
                      <ArrowDownIcon className="h-5 w-5 text-red-500 flex-shrink-0 ml-2" />
                    </div>
                  </div>

                  {/* Saldo del mes */}
                  <div className={`border-2 rounded-lg p-4 ${
                    selectedTreeBalance.balance >= 0 
                      ? 'bg-blue-50 border-blue-300' 
                      : 'bg-red-50 border-red-300'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="w-full">
                        <div className={`text-xs font-medium mb-1 ${
                          selectedTreeBalance.balance >= 0 ? 'text-blue-700' : 'text-red-700'
                        }`}>
                          Saldo
                        </div>
                        <div className={`text-xs mb-1.5 ${
                          selectedTreeBalance.balance >= 0 ? 'text-blue-600' : 'text-red-600'
                        }`}>
                          (Mes consultado)
                        </div>
                        <div className={`text-lg font-bold ${
                          selectedTreeBalance.balance >= 0 ? 'text-blue-600' : 'text-red-600'
                        }`}>
                          {formatCurrency(selectedTreeBalance.balance)}
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0 ml-2">
                        {selectedTreeBalance.balance >= 0 ? (
                          <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                          </svg>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 text-xs text-gray-500 text-center">
                {selectedTreeBalance.transactionCount} transacciones en este período
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalle de Semana */}
      {selectedWeekDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedWeekDetail(null)} />
          <div className="relative bg-white rounded-xl shadow-2xl max-w-7xl w-full max-h-[90vh] overflow-hidden">
            <div className={`px-6 py-4 rounded-t-xl ${
              selectedWeekDetail.type === 'entrada' 
                ? 'bg-gradient-to-r from-green-500 to-green-600' 
                : 'bg-gradient-to-r from-red-500 to-red-600'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Detalle de Transacciones - Semana {selectedWeekDetail.weekNumber}
                  </h3>
                  <p className="text-white/90 text-sm mt-0.5">
                    {selectedWeekDetail.weekRange} • {selectedWeekDetail.type === 'entrada' ? 'Entradas' : 'Salidas'}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedWeekDetail(null)}
                  className="p-1 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <XMarkIcon className="h-6 w-6 text-white" />
                </button>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
              <div className="mb-3">
                <div className="text-xs text-gray-600 mb-1">Subconcepto</div>
                <div className="font-medium text-gray-900">{selectedWeekDetail.subconcept}</div>
              </div>
              <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg ${
                selectedWeekDetail.type === 'entrada' 
                  ? 'bg-green-50 border border-green-200' 
                  : 'bg-red-50 border border-red-200'
              }`}>
                <span className={`text-xs font-medium ${
                  selectedWeekDetail.type === 'entrada' ? 'text-green-700' : 'text-red-700'
                }`}>
                  Total de la semana:
                </span>
                <span className={`text-lg font-bold ${
                  selectedWeekDetail.type === 'entrada' ? 'text-green-600' : 'text-red-600'
                }`}>
                  {formatCurrency(selectedWeekDetail.amount)}
                </span>
              </div>
            </div>

            <div className="overflow-y-auto" style={{ maxHeight: 'calc(90vh - 280px)' }}>
              <div className="px-6 py-4">
                {selectedWeekDetail.transactions.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-100 sticky top-0">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Fecha
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Monto
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Descripción
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Proveedor
                          </th>
                          {/* <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            División
                          </th> */}
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Estado
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {selectedWeekDetail.transactions
                          .sort((a, b) => {
                            const dateA = a.date?.toDate ? a.date.toDate() : new Date(a.date);
                            const dateB = b.date?.toDate ? b.date.toDate() : new Date(b.date);
                            return dateB - dateA;
                          })
                          .map((transaction, index) => {
                            const transactionDate = transaction.date?.toDate ? transaction.date.toDate() : new Date(transaction.date);
                            
                            const getPaymentStatusBadge = (status) => {
                              const statusConfig = {
                                pendiente: { 
                                  color: "bg-red-100 text-red-800", 
                                  text: "Pendiente",
                                  icon: <ClockIcon className="h-3 w-3 mr-1" />
                                },
                                parcial: { 
                                  color: "bg-yellow-100 text-yellow-800", 
                                  text: "Parcial",
                                  icon: <ClockIcon className="h-3 w-3 mr-1" />
                                },
                                pagado: { 
                                  color: "bg-green-100 text-green-800", 
                                  text: "Pagado",
                                  icon: <CheckCircleIcon className="h-3 w-3 mr-1" />
                                },
                              };
                              return statusConfig[status] || statusConfig.pendiente;
                            };

                            const paymentBadge = getPaymentStatusBadge(transaction.status);
                            
                            return (
                              <tr key={transaction.id || index} className="hover:bg-gray-50">
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                  {transactionDate.toLocaleDateString('es-MX', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}
                                </td>
                                <td className={`px-4 py-3 whitespace-nowrap text-sm text-right font-semibold ${
                                  selectedWeekDetail.type === 'entrada' ? 'text-green-600' : 'text-red-600'
                                }`}>
                                  {formatCurrency(transaction.amount || 0)}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate" title={transaction.description || 'Sin descripción'}>
                                  {transaction.description || 'Sin descripción'}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                  {transaction.providerName || 'Sin proveedor'}
                                </td>
                                {/* <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                  {transaction.division ? formatDivision(transaction.division) : '-'}
                                </td> */}
                                <td className="px-4 py-3 whitespace-nowrap text-sm">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${paymentBadge.color}`}>
                                    {paymentBadge.icon}
                                    {paymentBadge.text}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <p className="text-sm">No hay transacciones en esta semana para este subconcepto</p>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 rounded-b-xl">
              <div className="text-xs text-gray-600 text-center">
                Mostrando <strong>{selectedWeekDetail.transactions.length}</strong> transacciones de la semana {selectedWeekDetail.weekNumber}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Salidas Pendientes por Cubrirse */}
      {showPendingSalidasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowPendingSalidasModal(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl max-w-7xl w-full max-h-[90vh] overflow-hidden">
            <div className="px-6 py-4 rounded-t-xl bg-gradient-to-r from-orange-500 to-red-600">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Salidas Pendientes por Cubrirse
                  </h3>
                  <p className="text-white/90 text-sm mt-0.5">
                    Transacciones pendientes o parcialmente cubiertas en el período: {currentMonthName}
                  </p>
                </div>
                <button
                  onClick={() => setShowPendingSalidasModal(false)}
                  className="p-1 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <XMarkIcon className="h-6 w-6 text-white" />
                </button>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-50 border border-red-200">
                    <span className="text-xs font-medium text-red-700">
                      Total por cubrir:
                    </span>
                    <span className="text-lg font-bold text-red-600">
                      {formatCurrency(pendingSalidasTransactions.reduce((sum, t) => sum + (t.balance || t.amount), 0))}
                    </span>
                  </div>
                  <div className="text-sm text-gray-600">
                    <span className="font-medium">{pendingSalidasTransactions.length}</span> transacciones
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-y-auto" style={{ maxHeight: 'calc(90vh - 280px)' }}>
              <div className="px-6 py-4">
                {pendingSalidasTransactions.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-100 sticky top-0">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Fecha
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Categoría
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Concepto
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Subconcepto
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Monto Total
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Por Cubrir
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Proveedor
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Descripción
                          </th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider">
                            Estado
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {pendingSalidasTransactions
                          .sort((a, b) => {
                            const dateA = a.date?.toDate ? a.date.toDate() : new Date(a.date);
                            const dateB = b.date?.toDate ? b.date.toDate() : new Date(b.date);
                            return dateB - dateA;
                          })
                          .map((transaction, index) => {
                            const transactionDate = transaction.date?.toDate ? transaction.date.toDate() : new Date(transaction.date);
                            
                            const getPaymentStatusBadge = (status) => {
                              const statusConfig = {
                                pendiente: { 
                                  color: "bg-red-100 text-red-800", 
                                  text: "Pendiente",
                                  icon: <ClockIcon className="h-3 w-3 mr-1" />
                                },
                                parcial: { 
                                  color: "bg-yellow-100 text-yellow-800", 
                                  text: "Parcial",
                                  icon: <ClockIcon className="h-3 w-3 mr-1" />
                                },
                              };
                              return statusConfig[status] || statusConfig.pendiente;
                            };

                            const paymentBadge = getPaymentStatusBadge(transaction.status);
                            
                            return (
                              <tr key={transaction.id || index} className="hover:bg-gray-50">
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                  {transactionDate.toLocaleDateString('es-MX', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                  {transaction.generalName}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                  {transaction.conceptName}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                  {transaction.subconceptName}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-semibold text-gray-900">
                                  {formatCurrency(transaction.amount || 0)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-bold text-red-600">
                                  {formatCurrency(transaction.balance || transaction.amount || 0)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                  {transaction.providerName}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate" title={transaction.description || 'Sin descripción'}>
                                  {transaction.description || 'Sin descripción'}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-center">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${paymentBadge.color}`}>
                                    {paymentBadge.icon}
                                    {paymentBadge.text}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <p className="text-sm">No hay salidas pendientes por cubrirse en este período</p>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 rounded-b-xl">
              <div className="flex justify-between items-center">
                <div className="text-xs text-gray-600">
                  Mostrando <strong>{pendingSalidasTransactions.length}</strong> transacciones • Período: {currentMonthName}
                </div>
                <div className="text-sm font-bold text-red-600">
                  Total: {formatCurrency(pendingSalidasTransactions.reduce((sum, t) => sum + (t.balance || t.amount), 0))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default Reportes;
