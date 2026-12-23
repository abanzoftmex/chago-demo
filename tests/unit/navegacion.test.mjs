import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { menuDisenoNuevo, seccionActiva, esRutaActiva, accionesRegistrar, normalizarMigas } from '../../src/lib/navegacion.js';


const todos = () => true;
const ninguno = () => false;
const rutas = (menu) => menu.flatMap((s) => (s.hijos ? s.hijos.map((h) => h.href) : [s.href]));

test('cada ruta del menú nuevo existe como página', () => {
    for (const href of rutas(menuDisenoNuevo(todos, { desarrollo: true }))) {
        const archivo = href.replace(/^\//, '');
        const existe = ['.js', '/index.js'].some((ext) => {
            try { readFileSync(new URL(`../../src/pages/${archivo}${ext}`, import.meta.url)); return true; } catch { return false; }
        });
        assert.ok(existe, `no hay página para ${href}`);
    }
});

test('el menú nuevo lleva a los mismos destinos que el Sidebar (y no a otros)', () => {
    // /admin/configuracion solo redirige a Correos de notificación, que ya está en el
    // menú: enlazar las dos daría dos entradas para la misma página.
    const sidebar = readFileSync(new URL('../../src/components/layout/Sidebar.js', import.meta.url), 'utf8');
    const delSidebar = new Set([...sidebar.matchAll(/"(\/admin\/[a-z\-/]+)"/g)].map((m) => m[1]));
    const delNuevo = new Set(rutas(menuDisenoNuevo(todos, { desarrollo: true })));
    assert.deepEqual([...delSidebar].filter((r) => !delNuevo.has(r)), ['/admin/configuracion']);
    const redirige = readFileSync(new URL('../../src/pages/admin/configuracion.js', import.meta.url), 'utf8');
    assert.match(redirige, /router\.replace\("\/admin\/configuracion\/correos-notificacion"\)/);
    assert.ok(delNuevo.has('/admin/configuracion/correos-notificacion'));
    assert.deepEqual([...delNuevo].filter((r) => !delSidebar.has(r)), []);
});

test('sin permisos solo queda Hoy (como el Dashboard del Sidebar)', () => {
    assert.deepEqual(menuDisenoNuevo(ninguno).map((s) => s.id), ['hoy']);
    assert.deepEqual(accionesRegistrar(ninguno), []);
});

test('cada destino exige el mismo permiso que en el Sidebar', () => {
    const permisoDe = {
        '/admin/transacciones/entradas': 'canViewEntradas',
        '/admin/transacciones/salidas': 'canViewSalidas',
        '/admin/transacciones/historial': 'canViewHistorial',
        '/admin/transacciones/recurrentes': 'canManageTransactions',
        '/admin/transacciones/entradas-recurrentes': 'canManageTransactions',
        '/admin/reportes': 'canViewReports',
        '/admin/analisis-ia': 'canViewAnalisisIA',
        '/admin/catalogos/proveedores': 'canManageProviders',
        '/admin/catalogos/generales': 'canManageConcepts',
        '/admin/catalogos/conceptos': 'canManageConcepts',
        '/admin/catalogos/subconceptos': 'canManageDescriptions',
        '/admin/configuracion/catalogos': 'canManageSettings',
        '/admin/configuracion/logo': 'canManageSettings',
        '/admin/configuracion/correos-notificacion': 'canManageSettings',
        '/admin/configuracion/logs': 'canManageSettings',
        '/admin/configuracion/dev-tools': 'canManageSettings',
        '/admin/usuarios': 'canManageUsers',
    };
    for (const [href, permiso] of Object.entries(permisoDe)) {
        const soloEse = (p) => p === permiso;
        assert.ok(rutas(menuDisenoNuevo(soloEse, { desarrollo: true })).includes(href), `${href} con ${permiso}`);
        const todosMenosEse = (p) => p !== permiso;
        assert.ok(!rutas(menuDisenoNuevo(todosMenosEse, { desarrollo: true })).includes(href), `${href} sin ${permiso}`);
    }
});

test('Catálogos y Configuración van separados; General → Concepto → Subconcepto en árbol', () => {
    const menu = menuDisenoNuevo(todos);
    assert.deepEqual(menu.map((s) => s.id).slice(-2), ['catalogos', 'configuracion']);
    const catalogos = menu.find((s) => s.id === 'catalogos').hijos;
    const arbol = catalogos.filter((h) => h.nivel !== undefined);
    assert.deepEqual(arbol.map((h) => [h.etiqueta, h.nivel]), [['Generales', 0], ['Conceptos', 1], ['Subconceptos', 2]]);
    assert.ok(arbol.every((h) => h.grupo === arbol[0].grupo), 'el árbol va en un solo grupo, uno debajo del otro');
    const configuracion = menu.find((s) => s.id === 'configuracion').hijos.map((h) => h.href);
    assert.ok(configuracion.includes('/admin/usuarios') && !configuracion.some((h) => h.startsWith('/admin/catalogos/')));
});

test('Dev Tools solo en desarrollo', () => {
    assert.ok(!rutas(menuDisenoNuevo(todos)).includes('/admin/configuracion/dev-tools'));
});

test('la sección activa sigue a la página, también en subpáginas', () => {
    const menu = menuDisenoNuevo(todos);
    const activa = (p) => menu.filter((s) => seccionActiva(p, s)).map((s) => s.id);
    assert.deepEqual(activa('/admin/dashboard'), ['hoy']);
    assert.deepEqual(activa('/admin/transacciones/detalle/[id]'), ['movimientos']);
    assert.deepEqual(activa('/admin/transacciones/nueva-salida'), ['movimientos']);
    assert.deepEqual(activa('/admin/transacciones/recurrentes/nuevo'), ['recurrentes']);
    assert.deepEqual(activa('/admin/configuracion/logo'), ['configuracion']);
    assert.deepEqual(activa('/admin/catalogos/conceptos'), ['catalogos']);
    assert.deepEqual(activa('/admin/configuracion/catalogos'), ['catalogos'], 'Gestión de catálogos va con Catálogos');
    assert.deepEqual(activa('/admin/mi-perfil'), []);
    assert.equal(esRutaActiva('/admin/configuracion/logo', '/admin/configuracion'), false);
});

test('migas: aceptan name o label, sin enlaces muertos; la última es la página actual', () => {
    assert.deepEqual(
        normalizarMigas([
            { label: 'Dashboard', href: '/admin/dashboard' },
            { label: 'Catálogos', href: '#' },
            { label: 'Generales', href: '/admin/catalogos/generales' },
        ]),
        [
            { nombre: 'Hoy', href: '/admin/dashboard' },
            { nombre: 'Catálogos', href: null },
            { nombre: 'Generales', href: null },
        ],
    );
    assert.deepEqual(normalizarMigas([{ name: 'Configuración', href: '/admin/configuracion' }, { name: 'Logo' }]), [
        { nombre: 'Configuración', href: '/admin/configuracion' },
        { nombre: 'Logo', href: null },
    ]);
    assert.deepEqual(normalizarMigas([{ href: '/x' }, null]), []);
    assert.deepEqual(normalizarMigas(), []);
});
