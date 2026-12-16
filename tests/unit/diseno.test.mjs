import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    EXPERIMENTOS,
    esExperimento,
    experimentosDe,
    disenoNuevoActivo,
    vistaPreviaLocal,
    atributosDiseno,
    CLAVE_VISTA_PREVIA,
} from '../../src/lib/diseno.js';

test('solo un true literal enciende el diseño nuevo', () => {
    assert.equal(disenoNuevoActivo({ experimentos: { disenoNuevo: true } }), true);
    for (const valor of [undefined, null, false, 'true', 1, {}]) {
        assert.equal(disenoNuevoActivo({ experimentos: { disenoNuevo: valor } }), false, String(valor));
    }
    assert.equal(disenoNuevoActivo({}), false);
    assert.equal(disenoNuevoActivo(null), false);
});

test('apagado no agrega ningún atributo al layout: el negocio ve lo de siempre', () => {
    assert.deepEqual(atributosDiseno(false), {});
    assert.deepEqual(atributosDiseno(true), { 'data-diseno': 'nuevo' });
});

test('solo se aceptan claves conocidas (nada de __proto__ ni campos del negocio)', () => {
    assert.equal(esExperimento('disenoNuevo'), true);
    for (const clave of ['__proto__', 'constructor', 'posIntegration', 'nombreEmpresa', '', null, 1]) {
        assert.equal(esExperimento(clave), false, String(clave));
    }
});

test('experimentosDe normaliza a booleanos y no filtra otros campos', () => {
    assert.deepEqual(experimentosDe({ experimentos: { disenoNuevo: 'si', otra: true } }), { disenoNuevo: false });
    assert.deepEqual(Object.keys(experimentosDe(null)), Object.keys(EXPERIMENTOS));
});

function almacen() {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m };
}

test('la vista previa local se ignora siempre en producción', () => {
    const a = almacen();
    a.setItem(CLAVE_VISTA_PREVIA, 'nuevo');
    assert.equal(vistaPreviaLocal({ produccion: true, query: { diseno: 'nuevo' }, almacen: a }), null);
    assert.equal(vistaPreviaLocal({ produccion: true, query: {}, almacen: a }), null);
});

test('en desarrollo ?diseno= alterna, se recuerda y auto lo olvida', () => {
    const a = almacen();
    assert.equal(vistaPreviaLocal({ produccion: false, query: {}, almacen: a }), null);
    assert.equal(vistaPreviaLocal({ produccion: false, query: { diseno: 'nuevo' }, almacen: a }), true);
    assert.equal(vistaPreviaLocal({ produccion: false, query: {}, almacen: a }), true);
    assert.equal(vistaPreviaLocal({ produccion: false, query: { diseno: 'viejo' }, almacen: a }), false);
    assert.equal(vistaPreviaLocal({ produccion: false, query: { diseno: 'auto' }, almacen: a }), null);
    assert.equal(a.m.size, 0);
});

test('el CSS del diseño nuevo solo aplica bajo [data-diseno="nuevo"]', () => {
    // Garantía de "apagado = idéntico": cada regla de diseno-nuevo.css está acotada.
    const css = readFileSync(new URL('../../src/styles/diseno-nuevo.css', import.meta.url), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '');
    const selectores = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith('@'));
    for (const sel of selectores) {
        for (const parte of sel.split(',')) {
            assert.match(parte.trim(), /\[data-diseno="nuevo"\]/, `selector sin acotar: ${parte.trim()}`);
        }
    }
});

test('los react-select del árbol conservan sus colores de siempre con el diseño apagado', async () => {
    // Sin el diseño nuevo las variables --dn-* no existen y el navegador usa el
    // respaldo: tiene que ser exactamente el color que había antes.
    const { treeSelectStyles } = await import('../../src/components/forms/treeSelectStyles.js');
    const respaldo = (v) => (String(v).match(/var\(--dn-[a-z-]+, ([^)]+)\)/)?.[1] ?? v);
    const conFoco = treeSelectStyles.control({}, { isFocused: true });
    const sinFoco = treeSelectStyles.control({}, { isFocused: false });
    assert.equal(respaldo(conFoco.borderColor), '#f97316');
    assert.equal(respaldo(sinFoco.borderColor), '#D1D5DB');
    assert.equal(conFoco.boxShadow.replace(/var\(--dn-[a-z-]+, ([^)]+)\)/, '$1'), '0 0 0 2px #f9731633');
    assert.equal(respaldo(conFoco['&:hover'].borderColor), '#f97316');
});
