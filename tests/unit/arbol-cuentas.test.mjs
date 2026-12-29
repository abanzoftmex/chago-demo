import { test } from 'node:test';
import assert from 'node:assert/strict';

import { construirArbol, filtrarArbol, faltaEnGeneral, faltaEnConcepto, motivoNoEliminar } from '../../src/lib/arbolCuentas.js';

const catalogos = {
    generales: [
        { id: 'g2', name: 'Renta', type: 'salida' },
        { id: 'g1', name: 'Ventas', type: 'entrada' },
        { id: 'g3', name: 'Vacío', type: 'ambos' },
    ],
    conceptos: [
        { id: 'c1', name: 'Local', generalId: 'g2' },
        { id: 'c2', name: 'Bodega', generalId: 'g2' },
        { id: 'c3', name: 'Mostrador', generalId: 'g1' },
        { id: 'c9', name: 'Suelto', generalId: 'borrado' },
    ],
    subconceptos: [
        { id: 's1', name: 'Local 01-010 Tortas', conceptId: 'c1' },
        { id: 's2', name: 'Local 01-002', conceptId: 'c1' },
        { id: 's3', name: 'Contado', conceptId: 'c3' },
        { id: 's9', name: 'Perdido', conceptId: 'no-existe' },
    ],
};

test('arma el árbol en orden alfabético y cuenta las cuentas completas', () => {
    const { generales, resumen } = construirArbol(catalogos);
    assert.deepEqual(generales.map((g) => g.name), ['Renta', 'Vacío', 'Ventas']);
    const renta = generales[0];
    assert.deepEqual(renta.conceptos.map((c) => c.name), ['Bodega', 'Local']);
    assert.deepEqual(renta.conceptos[1].subconceptos.map((s) => s.name), ['Local 01-002', 'Local 01-010 Tortas']);
    assert.equal(resumen.cuentas, 3);
    assert.equal(resumen.generales, 3);
});

test('marca lo incompleto: General sin conceptos, Concepto sin subconceptos', () => {
    const { generales, resumen } = construirArbol(catalogos);
    const [renta, vacio, ventas] = generales;
    assert.equal(renta.completo, false);
    assert.equal(renta.conceptosIncompletos, 1);
    assert.equal(faltaEnGeneral(renta), '1 concepto sin subconcepto');
    assert.equal(vacio.completo, false);
    assert.equal(faltaEnGeneral(vacio), 'Falta agregar un concepto');
    assert.equal(ventas.completo, true);
    assert.equal(faltaEnGeneral(ventas), null);
    assert.equal(faltaEnConcepto(renta.conceptos[0]), 'Falta agregar un subconcepto');
    assert.equal(resumen.generalesIncompletos, 2);
    assert.equal(resumen.conceptosIncompletos, 1);
});

test('separa los huérfanos: sin General o sin Concepto', () => {
    const { huerfanos, resumen } = construirArbol(catalogos);
    assert.deepEqual(huerfanos.conceptos.map((c) => c.id), ['c9']);
    assert.deepEqual(huerfanos.subconceptos.map((s) => s.id), ['s9']);
    assert.equal(resumen.huerfanos, 2);
});

test('filtra por tipo del General y por incompletos', () => {
    const { generales } = construirArbol(catalogos);
    assert.deepEqual(filtrarArbol(generales, { tipo: 'salida' }).map((g) => g.name), ['Renta']);
    const incompletos = filtrarArbol(generales, { soloIncompletos: true });
    assert.deepEqual(incompletos.map((g) => g.name), ['Renta', 'Vacío']);
    assert.deepEqual(incompletos[0].conceptos.map((c) => c.name), ['Bodega']);
});

test('la búsqueda conserva el camino: ancestros y descendientes', () => {
    const { generales } = construirArbol(catalogos);
    // Coincide un subconcepto: se ve su General y su Concepto, solo con lo que coincide.
    const porSub = filtrarArbol(generales, { texto: 'tortas' });
    assert.deepEqual(porSub.map((g) => g.name), ['Renta']);
    assert.deepEqual(porSub[0].conceptos.map((c) => c.name), ['Local']);
    assert.deepEqual(porSub[0].conceptos[0].subconceptos.map((s) => s.name), ['Local 01-010 Tortas']);
    // Coincide un General: se ven todos sus hijos. Sin acentos también encuentra.
    const porGeneral = filtrarArbol(generales, { texto: 'vacio' });
    assert.deepEqual(porGeneral.map((g) => g.name), ['Vacío']);
    const porConcepto = filtrarArbol(generales, { texto: 'local' });
    assert.equal(porConcepto[0].conceptos[0].subconceptos.length, 2);
});

test('no deja eliminar lo que dejaría ramas sueltas ni lo del punto de venta', () => {
    const { generales } = construirArbol(catalogos);
    const [renta, vacio] = generales;
    assert.match(motivoNoEliminar(renta, 'general'), /Tiene 2 conceptos/);
    assert.equal(motivoNoEliminar(vacio, 'general'), null);
    assert.match(motivoNoEliminar(renta.conceptos[1], 'concepto'), /Tiene 2 subconceptos/);
    assert.equal(motivoNoEliminar(renta.conceptos[0], 'concepto'), null);
    assert.match(motivoNoEliminar({ locked: true }, 'subconcepto'), /punto de venta/);
});

test('filtrar nunca deja sin conceptos a un General que sí los tiene', () => {
    const { generales } = construirArbol(catalogos);
    for (const opciones of [{ soloIncompletos: true }, { texto: 'tortas' }, { texto: 'renta' }, { tipo: 'salida' }]) {
        for (const g of filtrarArbol(generales, opciones)) {
            const original = generales.find((o) => o.id === g.id);
            assert.equal(g.conceptos.length === 0, original.conceptos.length === 0, JSON.stringify(opciones));
        }
    }
});
