import { test } from 'node:test';
import assert from 'node:assert/strict';

import { filtrarUsuarios } from '../../src/lib/filtroUsuarios.js';

const usuarios = [
    { id: '1', displayName: 'José Pérez', email: 'jose@negocio.mx', tenantRole: 'admin' },
    { id: '2', displayName: 'Ana López', email: 'ana@negocio.mx', role: 'contador', isActive: false },
    { id: '3', email: 'visor@otro.mx', tenantRole: 'viewer', isActive: true },
];
const ids = (lista) => lista.map((u) => u.id);

test('sin filtros devuelve a todos', () => {
    assert.deepEqual(ids(filtrarUsuarios(usuarios)), ['1', '2', '3']);
});

test('busca por nombre o correo, sin acentos ni mayúsculas', () => {
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { texto: 'jose' })), ['1']);
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { texto: 'PÉREZ' })), ['1']);
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { texto: 'otro.mx' })), ['3']);
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { texto: '  negocio ' })), ['1', '2']);
});

test('filtra por rol (tenantRole o role) y por estado', () => {
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { rol: 'contador' })), ['2']);
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { estado: 'inactivos' })), ['2']);
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { estado: 'activos' })), ['1', '3'], 'sin isActive cuenta como activo');
    assert.deepEqual(ids(filtrarUsuarios(usuarios, { texto: 'negocio', estado: 'activos' })), ['1']);
});
