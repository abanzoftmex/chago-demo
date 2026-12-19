import test from 'node:test';
import assert from 'node:assert/strict';
import { tipoDeMetrica, etiquetaLegible, metricasDe, barrasDe, bloquesDeTexto, conNegritas } from '../../src/lib/asistente.js';

test('métricas: un gasto chico sigue siendo dinero y un porcentaje no es un conteo', () => {
    assert.equal(tipoDeMetrica('Gasto Más Alto', 850), 'dinero');
    assert.equal(tipoDeMetrica('Porcentaje del Total', 35.2), 'porcentaje');
    assert.equal(tipoDeMetrica('Número de Gastos', 4), 'conteo');
    assert.equal(tipoDeMetrica('Número de Transacciones', 2400), 'conteo');
    assert.equal(tipoDeMetrica('Proveedor', 'Lácteos'), 'texto');
});

test('métricas: acepta objeto o lista y descarta lo vacío', () => {
    assert.equal(etiquetaLegible('gastoPromedio'), 'Gasto promedio');
    assert.equal(etiquetaLegible('Gastos · diciembre'), 'Gastos · diciembre');
    assert.deepEqual(metricasDe({ totalGastos: 10, nada: null }), [{ etiqueta: 'Total gastos', valor: 10, tipo: 'dinero' }]);
    assert.equal(metricasDe([{ label: 'Balance', value: -5 }])[0].tipo, 'dinero');
    assert.deepEqual(metricasDe(null), []);
});

test('barras: prefiere la gráfica, usa la distribución si no hay y no inventa porcentajes', () => {
    const percentages = [{ label: 'Luz', value: 50, percentage: 25 }];
    assert.deepEqual(barrasDe({ percentages }), [{ etiqueta: 'Luz', valor: 50, porcentaje: 25, ancho: 100 }]);
    const b = barrasDe({ percentages, chartData: { type: 'bar', data: [{ label: 'A', value: 200000 }, { label: 'B', value: 50000 }] } });
    assert.deepEqual(b.map((f) => [f.etiqueta, f.ancho, f.porcentaje]), [['A', 100, null], ['B', 25, null]]);
    assert.deepEqual(barrasDe({ chartData: null, percentages: [] }), []);
    assert.deepEqual(barrasDe(null), []);
    assert.equal(barrasDe({ percentages: [{ label: 'X', value: 0 }] })[0].ancho, 0);
});

test('texto: títulos, viñetas con negritas y listas numeradas', () => {
    assert.deepEqual(bloquesDeTexto('**Detalles:**\n* **Concepto:** Luz\n\n1. **$5** - Luz\nFin'), [
        { tipo: 'titulo', texto: 'Detalles' },
        { tipo: 'vineta', texto: '**Concepto:** Luz' },
        { tipo: 'numero', numero: '1', texto: '**$5** - Luz' },
        { tipo: 'parrafo', texto: 'Fin' },
    ]);
    assert.deepEqual(conNegritas('a **b** c'), [
        { texto: 'a ', fuerte: false }, { texto: 'b', fuerte: true }, { texto: ' c', fuerte: false },
    ]);
});
