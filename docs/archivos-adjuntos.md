# Archivos adjuntos por negocio

Los comprobantes de transacciones y pagos viven en
`tenants/{tenantId}/adjuntos/{transactionId}/{archivo}`. `storage.rules` consulta
en Firestore si quien pide es miembro activo de ese negocio:

| Acción | Quién |
|---|---|
| Abrir | admin, contador, viewer del negocio |
| Subir (hasta 10 MB, sin sobrescribir) | admin, contador del negocio |
| Borrar | el servidor (`/api/files/delete`), que valida sesión, negocio y rol |
| Cambiar el logo | admin del negocio |

## Archivos anteriores

Siguen en `transactions/` y `payment-attachments/`. No hay que moverlos: cada
adjunto guarda su enlace (`fileUrl`) con un token propio, que no pasa por las
reglas. Con `storage.rules` publicado, esas carpetas quedan cerradas al navegador;
el servidor todavía puede borrar lo que hay en ellas.

**Límite conocido:** quien tenga el enlace completo de un archivo puede abrirlo sin
iniciar sesión. Así funcionan los enlaces de los correos de comprobantes.

## Orden para publicar

1. **Permiso.** El agente de Storage del proyecto
   (`service-<número>@gcp-sa-firebasestorage.iam.gserviceaccount.com`) necesita el rol
   `roles/firebaserules.firestoreServiceAgent`. La consola de Firebase y
   `firebase deploy` ofrecen otorgarlo al publicar reglas que consultan Firestore.
   Sin él, **toda subida nueva se niega**.
2. **Publicar `storage.transicion.rules`**: añade las rutas nuevas y deja las de
   antes como estaban. La versión actual de la aplicación sigue funcionando, salvo
   que solo un administrador puede cambiar el logo.
3. **Desplegar la aplicación** y subir un archivo de prueba en un negocio real.
4. **Al menos un día después**, publicar `storage.rules`, que cierra las rutas de
   antes. La espera es por las pestañas abiertas con la versión anterior.

Si las subidas fallan después del paso 3, lo primero es revisar el permiso del paso 1.

## Pruebas

`npm run test:adjuntos` usa los emuladores de Auth, Firestore y Storage.
