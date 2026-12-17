/**
 * POST /api/email/send: solo manda correos gente del negocio que puede capturar.
 *
 *   npm run test:correos
 *
 * Ejecuta el HANDLER REAL contra los emuladores de Auth y Firestore. El proveedor de
 * correo (Resend) está sustituido: ninguna prueba manda un correo.
 */
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';

import { registrarCargador } from './cargador.mjs';

for (const v of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST']) {
    if (!process.env[v]) {
        console.error(`Falta ${v}: esto solo corre contra los emuladores. Usa: npm run test:correos`);
        process.exit(1);
    }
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
    RESEND_API_KEY: 're_prueba',
});

// Todo lo que iría a Resend se queda aquí.
const enviados = [];
let rechazar = false;
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, opciones) => {
    if (!String(url).startsWith('https://api.resend.com')) return fetchReal(url, opciones);
    if (rechazar) return Response.json({ name: 'validation_error', message: 'no' }, { status: 422 });
    enviados.push(JSON.parse(opciones.body));
    return Response.json({ id: 'correo-1' });
};

const cargar = registrarCargador(path.resolve(import.meta.dirname, '../..'), import.meta.url);
const { default: admin } = await cargar('lib/firebase/firebaseAdmin.js');
const { default: enviar } = await cargar('pages/api/email/send.js');
const db = admin.firestore();

const CLAVE = 'ensayo-123';
const A = 'correos-alfa';
const B = 'correos-beta';
const CORREO = { to: 'conta@cliente.test', subject: 'Hola', html: '<p>Hola</p>' };

async function bearer(email) {
    const r = await fetchReal(
        `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=cualquiera`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: CLAVE, returnSecureToken: true }) },
    );
    return { authorization: `Bearer ${(await r.json()).idToken}` };
}

async function llamar({ method = 'POST', headers = {}, body } = {}) {
    let status = 200;
    let payload;
    const res = { setHeader() {}, status(c) { status = c; return res; }, json(p) { payload = p; return res; } };
    await enviar({ method, headers, body }, res);
    return { status, body: payload };
}

before(async () => {
    const gente = [['ana', A, 'admin'], ['conta', A, 'contador'], ['vera', A, 'viewer'], ['baja', A, 'admin', 'inactive'], ['beto', B, 'admin']];
    for (const [uid, negocio, role, status = 'active'] of gente) {
        await admin.auth().createUser({ uid: `correos-${uid}`, email: `${uid}@correos.test`, password: CLAVE });
        await db.doc(`tenants/${negocio}/members/correos-${uid}`).set({ role, status });
    }
});
beforeEach(() => { enviados.length = 0; rechazar = false; });

test('sin sesión o con un token inventado no sale nada', async () => {
    assert.equal((await llamar({ body: { ...CORREO, tenantId: A } })).status, 401);
    assert.equal((await llamar({ body: CORREO })).status, 400, 'como llamaba cualquiera antes');
    assert.equal((await llamar({ headers: { authorization: 'Bearer inventado' }, body: { ...CORREO, tenantId: A } })).status, 401);
    assert.deepEqual(enviados, []);
});

test('ni gente de otro negocio, ni dada de baja, ni solo de consulta', async () => {
    for (const quien of ['beto', 'baja', 'vera']) {
        const r = await llamar({ headers: await bearer(`${quien}@correos.test`), body: { ...CORREO, tenantId: A } });
        assert.equal(r.status, 403, quien);
    }
    assert.deepEqual(enviados, []);
});

test('admin y contador sí, con el remitente de siempre', async () => {
    for (const quien of ['ana', 'conta']) {
        const r = await llamar({ headers: await bearer(`${quien}@correos.test`), body: { ...CORREO, tenantId: A } });
        assert.deepEqual([r.status, r.body], [200, { success: true, id: 'correo-1' }], quien);
    }
    assert.equal(enviados.length, 2);
    assert.equal(enviados[0].to, CORREO.to);
    assert.match(enviados[0].from, /noreply@email\.jhernandez\.mx/);
});

test('faltan datos o hay varios destinatarios en una lista: 400', async () => {
    const headers = await bearer('ana@correos.test');
    for (const body of [{ ...CORREO, html: '' }, { ...CORREO, to: ['a@b.mx', 'c@d.mx'] }]) {
        assert.equal((await llamar({ headers, body: { ...body, tenantId: A } })).status, 400);
    }
    assert.equal((await llamar({ method: 'GET' })).status, 405);
    assert.deepEqual(enviados, []);
});

test('si el proveedor lo rechaza no se responde que salió', async () => {
    rechazar = true;
    const r = await llamar({ headers: await bearer('ana@correos.test'), body: { ...CORREO, tenantId: A } });
    assert.equal(r.status, 502);
});
