import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    porPagar, fraseDelDia, ultimosRegistros, ultimosPagos, dondeSeVaMas, restante, finDeSemana,
    porcentajeGastado, nombreParaSaludo, nombrar,
} from '../../src/lib/hoy.js';

// Miércoles 16 de diciembre de 2026, 10:00.
const HOY = new Date(2026, 11, 16, 10, 0);
const d = (dia, h = 12) => new Date(2026, 11, dia, h);

test('el fin de semana es el domingo 20', () => {
    assert.equal(finDeSemana(HOY).getDate(), 20);
    assert.equal(finDeSemana(new Date(2026, 11, 20, 9)).getDate(), 20, 'en domingo, ese mismo domingo');
});

test('restante: respeta el saldo, lo pagado y el estado', () => {
    assert.equal(restante({ amount: 100, balance: 40 }), 40);
    assert.equal(restante({ amount: 100, totalPaid: 30 }), 70);
    assert.equal(restante({ amount: 100, status: 'pagado', balance: 100 }), 0);
    assert.equal(restante({ amount: 100, balance: -5 }), 0);
});

test('por pagar: solo salidas con saldo, ordenadas y clasificadas', () => {
    const tx = [
        { id: 'a', type: 'salida', amount: 500, balance: 500, date: d(22) },
        { id: 'b', type: 'salida', amount: 300, balance: 300, date: d(10) },
        { id: 'c', type: 'salida', amount: 200, balance: 0, status: 'pagado', date: d(12) },
        { id: 'e', type: 'entrada', amount: 900, balance: 900, date: d(14) },
        { id: 'f', type: 'salida', amount: 100, balance: 60, status: 'parcial', date: d(16, 18) },
        { id: 'g', type: 'salida', amount: 50, balance: 50, date: d(19) },
    ];
    const r = porPagar(tx, HOY);
    assert.deepEqual(r.items.map((i) => i.t.id), ['b', 'f', 'g', 'a']);
    assert.deepEqual(r.items.map((i) => i.cuando), ['vencido', 'hoy', 'semana', 'despues']);
    assert.equal(r.total, 300 + 60 + 50 + 500);
    assert.deepEqual([r.vencidos, r.hoy, r.semana], [1, 1, 1]);
    assert.deepEqual(porPagar(tx, HOY, { tipo: 'entrada' }).items.map((i) => i.t.id), ['e']);
});

test('la frase prioriza lo vencido, luego hoy, luego la semana', () => {
    assert.equal(fraseDelDia({ vencidos: 2, hoy: 1, semana: 0 }), 'Tienes 2 pagos vencidos.');
    assert.equal(fraseDelDia({ vencidos: 1, hoy: 0, semana: 0 }), 'Tienes 1 pago vencido.');
    assert.equal(fraseDelDia({ vencidos: 0, hoy: 1, semana: 3 }), 'Hoy vence 1 pago.');
    assert.equal(fraseDelDia({ vencidos: 0, hoy: 0, semana: 2 }), 'Esta semana vencen 2 pagos.');
    assert.equal(fraseDelDia({ vencidos: 0, hoy: 0, semana: 0 }), 'No tienes pagos por vencer esta semana.');
});

test('lo último registrado va por fecha de captura', () => {
    const tx = [
        { id: 'viejo', createdAt: { toDate: () => d(1) }, date: d(20) },
        { id: 'nuevo', createdAt: { toDate: () => d(15) }, date: d(2) },
        { id: 'sinFecha' },
    ];
    assert.deepEqual(ultimosRegistros(tx, 5).map((x) => x.t.id), ['nuevo', 'viejo']);
    const muchos = Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, createdAt: d(i + 1) }));
    assert.equal(ultimosRegistros(muchos).length, 6, 'por omisión, 6');
});

test('lo último pagado: un renglón por pago, por captura, con total y resta del movimiento', () => {
    const pagos = [
        // Dos pagos del mismo movimiento: salen los dos.
        { id: 'p1', transactionId: 'pily', amount: 3000, parentAmount: 10000, parentBalance: 5000, createdAt: { toDate: () => d(14) }, date: d(14) },
        { id: 'p2', transactionId: 'pily', amount: 2000, parentAmount: 10000, parentBalance: 5000, createdAt: { toDate: () => d(16, 9) }, date: d(10) },
        // Sin fecha de captura: se usa la del pago.
        { id: 'p3', transactionId: 'luz', amount: 800, parentAmount: 800, parentBalance: 0, date: d(15) },
        { id: 'sinFecha', transactionId: 'x', amount: 1 },
    ];
    const r = ultimosPagos(pagos);
    assert.deepEqual(r.map((x) => x.p.id), ['p2', 'p3', 'p1'], 'por captura, no por la fecha que se le puso al pago');
    assert.deepEqual(
        r.map(({ pagado, total, resta }) => [pagado, total, resta]),
        [[2000, 10000, 5000], [800, 800, 0], [3000, 10000, 5000]]
    );
    assert.equal(ultimosPagos(pagos, 1).length, 1);
    assert.equal(ultimosPagos([{ amount: 1, parentAmount: 1, parentBalance: -3, date: d(1) }])[0].resta, 0, 'resta nunca negativa');
    assert.deepEqual(ultimosPagos(undefined), []);
});

test('dónde se va más: agrupa salidas por Concepto, con su General, y calcula porcentajes', () => {
    const generals = [{ id: 'g1', name: 'Gastos operativos' }, { id: 'g2', name: 'Personal' }];
    const concepts = [
        { id: 'c1', name: 'Renta', generalId: 'g1' },
        { id: 'c2', name: 'Luz', generalId: 'g1' },
        { id: 'c3', name: 'Nómina', generalId: 'g2' },
    ];
    const tx = [
        { type: 'salida', amount: 400, conceptId: 'c1', generalId: 'g1' },
        { type: 'salida', amount: 200, conceptId: 'c1', generalId: 'g1' },
        { type: 'salida', amount: 300, conceptId: 'c3', generalId: 'g2' },
        { type: 'salida', amount: 50, conceptId: 'c2', generalId: 'g1' },
        { type: 'salida', amount: 30, conceptName: 'Gasto inicial' },
        { type: 'salida', amount: 20 },
        { type: 'entrada', amount: 5000, conceptId: 'c1' },
    ];
    const r = dondeSeVaMas(tx, { concepts, generals }, 2);
    assert.equal(r.total, 1000);
    assert.equal(r.conceptos, 5, 'cuenta todos los conceptos con salidas, no solo los mostrados');
    assert.deepEqual(
        r.items.map((x) => [x.nombre, x.general, x.porcentaje, Math.round(x.ancho)]),
        [['Renta', 'Gastos operativos', 60, 100], ['Nómina', 'Personal', 30, 50]]
    );
    const todos = dondeSeVaMas(tx, { concepts, generals });
    assert.equal(todos.items.length, 5, 'por omisión, top 5');
    assert.deepEqual(todos.items.slice(3).map((x) => x.nombre), ['Gasto inicial', 'Sin concepto']);

    const entradas = dondeSeVaMas(tx, { concepts, generals }, 5, { tipo: 'entrada' });
    assert.equal(entradas.total, 5000, 'con tipo entrada solo cuenta entradas');
    assert.deepEqual(entradas.items.map((x) => [x.nombre, x.porcentaje]), [['Renta', 100]]);
});

test('detalles: porcentaje gastado, saludo y nombre del movimiento', () => {
    assert.equal(porcentajeGastado(1000, 740), 74);
    assert.equal(porcentajeGastado(0, 50), null);
    assert.equal(nombreParaSaludo({ displayName: 'Ana López' }), 'Ana');
    assert.equal(nombreParaSaludo({ email: 'conta@negocio.mx' }), 'conta');
    const cat = { providers: [{ id: 'p', name: 'Lácteos del Valle' }], concepts: [{ id: 'c', name: 'Lácteos' }], generals: [{ id: 'g', name: 'Insumos' }] };
    assert.deepEqual(nombrar({ providerId: 'p', conceptId: 'c', generalId: 'g' }, cat), { nombre: 'Lácteos del Valle', detalle: 'Insumos · Lácteos' });
    assert.deepEqual(nombrar({ conceptId: 'c', generalId: 'g', type: 'salida' }, cat), { nombre: 'Lácteos', detalle: 'Insumos' });
});
