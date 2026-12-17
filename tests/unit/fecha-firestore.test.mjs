import { test } from 'node:test';
import assert from 'node:assert/strict';

import { aFecha } from '../../src/lib/fechaFirestore.js';

const ms = Date.UTC(2026, 11, 16, 12, 0, 0);

test('Timestamp serializado por la API ({ _seconds }) da la fecha correcta', () => {
    assert.equal(aFecha({ _seconds: ms / 1000, _nanoseconds: 0 }).getTime(), ms);
});

test('Timestamp del cliente (.seconds o toDate) da la fecha correcta', () => {
    assert.equal(aFecha({ seconds: ms / 1000, nanoseconds: 0 }).getTime(), ms);
    assert.equal(aFecha({ toDate: () => new Date(ms) }).getTime(), ms);
});

test('Date, texto ISO y milisegundos', () => {
    assert.equal(aFecha(new Date(ms)).getTime(), ms);
    assert.equal(aFecha(new Date(ms).toISOString()).getTime(), ms);
    assert.equal(aFecha(ms).getTime(), ms);
});

test('lo que no es fecha da null, nunca «Invalid Date»', () => {
    for (const v of [null, undefined, '', 'no es fecha', {}, { seconds: 'x' }, new Date('x')]) {
        assert.equal(aFecha(v), null);
    }
});
