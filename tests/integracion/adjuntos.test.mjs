/**
 * Archivos adjuntos: cada negocio solo toca los suyos.
 *
 *   npm run test:adjuntos
 *
 * Corre `storage.rules` y `storage.transicion.rules` y el HANDLER REAL de
 * /api/files/delete contra los emuladores de Auth, Firestore y Storage.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getDownloadURL, deleteObject, listAll } from 'firebase/storage';

import { registrarCargador } from './cargador.mjs';

for (const v of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST']) {
    if (!process.env[v]) {
        console.error(`Falta ${v}: esto solo corre contra los emuladores. Usa: npm run test:adjuntos`);
        process.exit(1);
    }
}
for (const k of ['GOOGLE_APPLICATION_CREDENTIALS', 'FIREBASE_CONFIG']) delete process.env[k];

const BUCKET = 'demo-chago.appspot.com';
const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
});
Object.assign(process.env, {
    FIREBASE_PROJECT_ID: 'demo-chago',
    FIREBASE_CLIENT_EMAIL: 'prueba@demo-chago.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: privateKey,
    FIREBASE_STORAGE_BUCKET: BUCKET,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: BUCKET,
});

const raiz = path.resolve(import.meta.dirname, '../..');
const cargar = registrarCargador(raiz, import.meta.url);
const { default: admin } = await cargar('lib/firebase/firebaseAdmin.js');
const { default: borrar } = await cargar('pages/api/files/delete.js');
const { rutaAdjunto, rutasPosibles } = await cargar('lib/adjuntos.js');
const db = admin.firestore();
const bucket = admin.storage().bucket();

const A = 'adj-alfa';
const B = 'adj-beta';
const CLAVE = 'ensayo-123';
const BYTES = new Uint8Array([1, 2, 3]);
let n = 0;
const archivo = () => `${Date.now()}_${n++}.pdf`;

async function bearer(quien) {
    const r = await fetch(
        `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=cualquiera`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${quien}@adjuntos.test`, password: CLAVE, returnSecureToken: true }) },
    );
    return { authorization: `Bearer ${(await r.json()).idToken}` };
}
async function llamar(quien, body, method = 'POST') {
    let status = 200;
    const res = { setHeader() {}, status(c) { status = c; return res; }, json() { return res; } };
    await borrar({ method, headers: quien ? await bearer(quien) : {}, body }, res);
    return status;
}
const guardar = (ruta) => bucket.file(ruta).save(Buffer.from(BYTES));
const existe = async (ruta) => (await bucket.file(ruta).exists())[0];

before(async () => {
    const gente = [['ana', A, 'admin'], ['conta', A, 'contador'], ['vera', A, 'viewer'], ['baja', A, 'admin', 'inactive'], ['beto', B, 'admin']];
    for (const [uid, negocio, role, status = 'active'] of gente) {
        await admin.auth().createUser({ uid: `adj-${uid}`, email: `${uid}@adjuntos.test`, password: CLAVE });
        await db.doc(`tenants/${negocio}/members/adj-${uid}`).set({ role, status });
    }
});

for (const reglas of ['storage.transicion.rules', 'storage.rules']) {
    test(reglas, async (t) => {
        const [host, port] = process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':');
        const entorno = await initializeTestEnvironment({
            projectId: 'demo-chago',
            storage: { rules: readFileSync(path.join(raiz, reglas), 'utf8'), host, port: Number(port) },
        });
        const de = (uid) => (uid ? entorno.authenticatedContext(`adj-${uid}`) : entorno.unauthenticatedContext()).storage(`gs://${BUCKET}`);
        const subir = (uid, ruta, bytes = BYTES) => uploadBytes(ref(de(uid), ruta), bytes);
        const abrir = (uid, ruta) => getDownloadURL(ref(de(uid), ruta));

        await t.test('admin y contador suben a su negocio; nadie más', async () => {
            await assertSucceeds(subir('ana', rutaAdjunto(A, 'tx1', archivo())));
            await assertSucceeds(subir('conta', rutaAdjunto(A, 'tx1', archivo())));
            for (const uid of ['vera', 'baja', 'beto', null]) await assertFails(subir(uid, rutaAdjunto(A, 'tx1', archivo())));
        });
        await t.test('lo abre la gente activa del negocio; los de otro negocio no', async () => {
            const ruta = rutaAdjunto(A, 'tx1', archivo());
            await guardar(ruta);
            for (const uid of ['ana', 'conta', 'vera']) await assertSucceeds(abrir(uid, ruta));
            for (const uid of ['baja', 'beto', null]) await assertFails(abrir(uid, ruta));
        });
        await t.test('nadie sobrescribe, borra ni lista desde el navegador; ni sube más de 10 MB', async () => {
            const ruta = rutaAdjunto(A, 'tx1', archivo());
            await guardar(ruta);
            await assertFails(subir('ana', ruta));
            await assertFails(deleteObject(ref(de('ana'), ruta)));
            await assertFails(listAll(ref(de('ana'), `tenants/${A}/adjuntos/tx1`)));
            await assertFails(subir('ana', rutaAdjunto(A, 'tx1', archivo()), new Uint8Array(10 * 1024 * 1024 + 1)));
        });
        await t.test('el logo lo cambia solo el administrador de ese negocio y lo ve cualquiera', async () => {
            const logo = `branding/${A}/logo.png`;
            await assertSucceeds(subir('ana', logo));
            await assertSucceeds(subir('ana', logo));
            for (const uid of ['conta', 'beto', null]) await assertFails(subir(uid, logo));
            await assertFails(subir('beto', 'branding/logo'));
            await assertSucceeds(abrir(null, logo));
        });
        await t.test('rutas de antes', async () => {
            for (const carpeta of ['transactions', 'payment-attachments']) {
                const ruta = `${carpeta}/tx1/${archivo()}`;
                await guardar(ruta);
                const espera = reglas === 'storage.rules' ? assertFails : assertSucceeds;
                await espera(abrir('ana', ruta));
                await espera(subir('ana', `${carpeta}/tx1/${archivo()}`));
                await assertFails(abrir(null, ruta));
            }
        });
        await entorno.cleanup();
    });
}

test('borrar: quita el archivo esté en la ruta nueva o en cualquiera de las de antes', async () => {
    for (const i of [0, 1, 2]) {
        const nombre = archivo();
        const ruta = rutasPosibles(A, 'txBorrar', nombre)[i];
        await guardar(ruta);
        await db.doc(`tenants/${A}/transacciones/txBorrar`).set({ attachments: [{ fileName: nombre }] });
        assert.equal(await llamar('conta', { tenantId: A, tipo: 'transaccion', id: 'txBorrar', fileNames: [nombre] }), 200);
        assert.equal(await existe(ruta), false, ruta);
    }
    assert.equal(await llamar('ana', { tenantId: A, tipo: 'transaccion', id: 'txBorrar', fileNames: [(await db.doc(`tenants/${A}/transacciones/txBorrar`).get()).data().attachments[0].fileName] }), 200, 'si ya no existe, no estorba');
});

test('borrar: niega a quien no debe y conserva el archivo', async () => {
    const nombre = archivo();
    const ruta = rutaAdjunto(A, 'txPago', nombre);
    await guardar(ruta);
    await db.doc(`tenants/${A}/payments/pago1`).set({ transactionId: 'txPago', attachments: [{ fileName: nombre }] });
    await db.doc(`tenants/${A}/payments/pagoPos`).set({ transactionId: 'txPago', locked: true, attachments: [{ fileName: nombre }] });
    const pago = { tenantId: A, tipo: 'pago', id: 'pago1', fileNames: [nombre] };

    assert.equal(await llamar(null, pago), 401);
    assert.equal(await llamar('ana', pago, 'GET'), 405);
    for (const uid of ['beto', 'baja', 'vera', 'conta']) assert.equal(await llamar(uid, pago), 403, uid);
    assert.equal(await llamar('beto', { ...pago, tenantId: B }), 404, 'desde su negocio no alcanza el pago de otro');
    assert.equal(await llamar('ana', { ...pago, id: 'pagoPos' }), 403, 'lo del punto de venta no se toca');
    assert.equal(await llamar('ana', { ...pago, fileNames: ['otro.pdf'] }), 404);
    assert.equal(await llamar('ana', { ...pago, fileNames: ['../../x'] }), 404);
    assert.equal(await llamar('ana', { ...pago, tipo: 'constructor' }), 400);
    assert.equal(await llamar('ana', { ...pago, tenantId: `${A}/x` }), 400);
    assert.equal(await existe(ruta), true);

    assert.equal(await llamar('ana', pago), 200);
    assert.equal(await existe(ruta), false);
});

after(() => Promise.all(admin.apps.map((app) => app.delete())));
