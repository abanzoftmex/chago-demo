/**
 * PDF del reporte (Reportes › Exportar PDF).
 *
 * Aquí solo se junta lo que el PDF necesita de Firestore (logo y catálogos para
 * nombrar los movimientos); el diseño vive en lib/pdf/reporteEjecutivo.js.
 */

import { jsPDF } from 'jspdf';
import { settingsService } from './settingsService';
import { dibujarReporte } from '../pdf/reporteEjecutivo';

/**
 * @param {object[]} transactions
 * @param {object} stats
 * @param {object} filters
 * @param conceptService, providerService, generalService, subconceptService  services de catálogos
 * @param {string|null} tenantId
 * @param {{ nombreNegocio?: string }} [opciones]
 */
export const createEnhancedPDFReport = async (
    transactions,
    stats,
    filters,
    conceptService,
    providerService,
    generalService,
    subconceptService,
    tenantId = null,
    { nombreNegocio = '' } = {}
) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const logoUrl = await settingsService.getLogo(tenantId).catch(() => null);

    // Catálogos solo si hay movimientos que nombrar (tenant-scoped: sin tenantId, los services fallan)
    let catalogos = {};
    if (transactions?.length) {
        const leer = (service) => (service?.getAll ? service.getAll(tenantId).catch(() => []) : Promise.resolve([]));
        const [concepts, providers, generals, subconcepts] = await Promise.all([
            leer(conceptService),
            leer(providerService),
            leer(generalService),
            leer(subconceptService),
        ]);
        catalogos = { concepts, providers, generals, subconcepts };
    }

    await dibujarReporte(doc, { transactions, stats, filters, catalogos, logoUrl, nombreNegocio });
    return doc;
};
