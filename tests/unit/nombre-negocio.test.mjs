import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limpiarNombreNegocio, validarNombreNegocio, puedeRenombrarNegocio } from '../../src/lib/nombreNegocio.js';

test('el nombre se limpia: sin espacios de sobra', () => {
    assert.equal(limpiarNombreNegocio('  Tortas   Doña  Pily  '), 'Tortas Doña Pily');
    assert.equal(limpiarNombreNegocio(undefined), '');
});

test('se exige entre 2 y 80 caracteres, ya limpio', () => {
    assert.deepEqual(validarNombreNegocio('  La   Esquina '), { ok: true, nombre: 'La Esquina' });
    assert.equal(validarNombreNegocio(' a ').ok, false);
    assert.equal(validarNombreNegocio('   ').ok, false);
    assert.equal(validarNombreNegocio('x'.repeat(80)).ok, true);
    assert.equal(validarNombreNegocio('x'.repeat(81)).ok, false);
});

test('solo el rol admin del negocio puede renombrarlo', () => {
    assert.equal(puedeRenombrarNegocio('admin'), true);
    for (const rol of ['contador', 'viewer', 'administrativo', 'director_general', undefined]) {
        assert.equal(puedeRenombrarNegocio(rol), false, String(rol));
    }
});
