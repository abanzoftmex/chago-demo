import { test } from 'node:test';
import assert from 'node:assert/strict';
import { separarCorreos, correosDudosos } from '../../src/lib/correos.js';

test('separa por coma o salto de línea y descarta lo vacío', () => {
    assert.deepEqual(separarCorreos(' a@b.mx, c@d.mx\n\ne@f.mx ,'), ['a@b.mx', 'c@d.mx', 'e@f.mx']);
    assert.deepEqual(separarCorreos(''), []);
    assert.deepEqual(separarCorreos(undefined), []);
});

test('señala lo que no tiene forma de correo', () => {
    assert.deepEqual(correosDudosos('a@b.mx, sin-arroba, x@y\nc@d.com.mx'), ['sin-arroba', 'x@y']);
    // Punto y coma o espacio: son dos correos pegados, no uno
    assert.deepEqual(correosDudosos('a@b.mx; c@d.mx'), ['a@b.mx; c@d.mx']);
    assert.deepEqual(correosDudosos('a@b.mx c@d.mx'), ['a@b.mx c@d.mx']);
    assert.deepEqual(correosDudosos(''), []);
});
