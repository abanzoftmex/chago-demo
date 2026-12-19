import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { registrarCargador } from '../integracion/cargador.mjs';

process.env.NEXT_PUBLIC_VERSION = 'v1';
const cargar = registrarCargador(path.resolve(import.meta.dirname, '../..'), import.meta.url);
const { hayVersionNueva, seAvisaEn } = await cargar('lib/version.js');
const { default: version } = await cargar('pages/api/version.js');

test('avisa solo si las dos marcas existen y son distintas', () => {
    assert.equal(hayVersionNueva('v1', 'v2'), true);
    assert.equal(hayVersionNueva('v1', 'v1'), false);
    for (const nada of [null, undefined, '', 5]) assert.equal(hayVersionNueva('v1', nada), false);
    assert.equal(hayVersionNueva('', 'v2'), false, 'en desarrollo no hay marca');
});

test('en el acceso no se avisa', () => {
    assert.equal(seAvisaEn('/login'), false);
    assert.equal(seAvisaEn('/admin/dashboard'), true);
});

test('/api/version contesta la marca y prohíbe guardarla en caché', () => {
    const cabeceras = {};
    let cuerpo;
    const res = { setHeader(k, v) { cabeceras[k] = v; }, status() { return res; }, json(c) { cuerpo = c; } };
    version({}, res);
    assert.deepEqual(cuerpo, { version: 'v1' });
    assert.match(cabeceras['Cache-Control'], /no-store/);
});
