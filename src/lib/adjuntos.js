/**
 * Dónde vive cada archivo adjunto (transacciones y pagos) en Storage.
 *
 * La ruta lleva el negocio para que `storage.rules` pueda comprobar que quien
 * sube o abre el archivo pertenece a él. Antes solo llevaba el id de la
 * transacción, y cualquier cuenta con sesión podía llegar a los de otro negocio.
 */

export const rutaAdjunto = (tenantId, transactionId, fileName) => {
  for (const parte of [tenantId, transactionId, fileName]) {
    if (!parte || typeof parte !== "string" || parte.includes("/")) {
      throw new Error("Ruta de archivo inválida");
    }
  }
  return `tenants/${tenantId}/adjuntos/${transactionId}/${fileName}`;
};

/**
 * Todos los sitios donde puede estar un adjunto: el de ahora y los dos de antes.
 * Son dos porque los que se añadían al crear la transacción se guardaban en la
 * carpeta de los pagos.
 */
export const rutasPosibles = (tenantId, transactionId, fileName) => [
  rutaAdjunto(tenantId, transactionId, fileName),
  `transactions/${transactionId}/${fileName}`,
  `payment-attachments/${transactionId}/${fileName}`,
];
