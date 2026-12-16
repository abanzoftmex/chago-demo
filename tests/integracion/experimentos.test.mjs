/**
 * Funciones en prueba por negocio (servidor): el switch «Diseño nuevo».
 *
 *   npm run test:experimentos
 *
 * Ejecuta el HANDLER REAL de /api/admin/tenant-experiment contra el emulador.
 * Solo habla con el emulador. Aborta si no está.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';

import { registrarCargador } from './cargador.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST) {
    console.error('Falta FIRESTORE_EMULATOR_HOST: esto solo corre contra el emulador. Usa: npm run test:experimentos');
    process.exit(1);
}
for (const k of ['GOOGLE_APPLICATION_CREDENTIALS', 'FIREBASE_CONFIG']) delete process.env[k];

const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
});
Object.assign(process.env, {
    FIREBASE_PROJECT_ID: 'demo-chago',
    FIREBASE_CLIENT_EMAIL: 'prueba@demo-chago.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: privateKey,
    TENANT_SETUP_PASSWORD: 'clave-de-prueba',
    FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:1',
});

const RAIZ = path.resolve(import.meta.dirname, '../..');
const cargar = registrarCargador(RAIZ, import.meta.url);

const { default: admin } = await cargar('lib/firebase/firebaseAdmin.js');
const { default: experimento } = await cargar('pages/api/admin/tenant-experiment.js');
const { default: detalle } = await cargar('pages/api/admin/tenant-details.js');
const { createSetupSessionCookie } = await cargar('lib/server/setupSession.js');

assert.equal(admin.app().options.projectId ?? admin.app().options.credential?.projectId, 'demo-chago');
const db = admin.firestore();

async function llamar(handler, { method = 'PUT', headers = {}, body, query = {} } = {}) {
    let status = 200;
    let payload;
    const res = {
        setHeader() {},
        status(c) { status = c; return res; },
        json(p) { payload = p; return res; },
    };
    await handler({ method, headers, body, query }, res);
    return { status, body: payload };
}

const cookie = () => ({ cookie: createSetupSessionCookie('clave-de-prueba').split(';')[0] });
const T = 'negocio-experimentos';
const ORIGINAL = {
    nombreEmpresa: 'Taller Uno',
    ownerUid: 'dueno',
    posIntegration: { enabled: true, tokenHash: 'abc', generalId: 'g1' },
};
const leer = async () => (await db.collection('tenants').doc(T).get()).data();

before(async () => { await db.collection('tenants').doc(T).set(ORIGINAL); });
after(async () => { await admin.app().delete().catch(() => {}); });

test('sin la cookie de superadmin no cambia nada', async () => {
    const r = await llamar(experimento, { body: { tenantId: T, experimento: 'disenoNuevo', activo: true } });
    assert.equal(r.status, 401);
    assert.equal((await leer()).experimentos, undefined);
});

test('rechaza método, claves desconocidas y valores que no son booleanos', async () => {
    assert.equal((await llamar(experimento, { method: 'POST', headers: cookie(), body: {} })).status, 405);
    for (const body of [
        { tenantId: T, experimento: '__proto__', activo: true },
        { tenantId: T, experimento: 'posIntegration', activo: true },
        { tenantId: T, experimento: 'disenoNuevo', activo: 'true' },
        { tenantId: T, experimento: 'disenoNuevo' },
        { experimento: 'disenoNuevo', activo: true },
    ]) {
        assert.equal((await llamar(experimento, { headers: cookie(), body })).status, 400, JSON.stringify(body));
    }
    assert.equal((await llamar(experimento, { headers: cookie(), body: { tenantId: 'no-existe', experimento: 'disenoNuevo', activo: true } })).status, 404);
    assert.equal((await db.collection('tenants').doc('no-existe').get()).exists, false, 'no crea negocios');
    assert.deepEqual(await leer(), ORIGINAL);
});

test('encender y apagar toca SOLO experimentos.disenoNuevo', async () => {
    const on = await llamar(experimento, { headers: cookie(), body: { tenantId: T, experimento: 'disenoNuevo', activo: true } });
    assert.equal(on.status, 200, JSON.stringify(on.body));
    assert.deepEqual(on.body.experimentos, { disenoNuevo: true });
    assert.deepEqual(await leer(), { ...ORIGINAL, experimentos: { disenoNuevo: true } });

    const d = await llamar(detalle, { method: 'GET', headers: cookie(), query: { tenantId: T } });
    assert.deepEqual(d.body.tenant.experimentos, { disenoNuevo: true }, 'el detalle lo muestra');

    const off = await llamar(experimento, { headers: cookie(), body: { tenantId: T, experimento: 'disenoNuevo', activo: false } });
    assert.deepEqual(off.body.experimentos, { disenoNuevo: false });
    assert.deepEqual(await leer(), { ...ORIGINAL, experimentos: { disenoNuevo: false } });
});
