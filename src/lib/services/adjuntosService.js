import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, storage } from "../firebase/firebaseConfig";
import { rutaAdjunto } from "../adjuntos";

/** Sube un archivo ya validado a la carpeta del negocio y devuelve el adjunto. */
export async function subirAdjunto(file, transactionId, tenantId) {
  const fileName = `${Date.now()}_${file.name}`;
  const snapshot = await uploadBytes(ref(storage, rutaAdjunto(tenantId, transactionId, fileName)), file, {
    contentType: file.type || "application/octet-stream",
    customMetadata: {
      originalFileName: file.name,
      uploadedAt: new Date().toISOString(),
    },
  });

  return {
    fileName,
    fileUrl: await getDownloadURL(snapshot.ref),
    fileType: file.type,
    fileSize: file.size,
    uploadedAt: new Date(),
  };
}

/**
 * Borra de Storage archivos de una transacción o de un pago. Lo hace el servidor:
 * comprueba negocio y rol, y alcanza también los archivos guardados en las rutas
 * de antes, que el navegador ya no puede tocar.
 *
 * Hay que llamarla ANTES de quitar el adjunto del documento: el servidor solo
 * borra archivos que el documento todavía tiene.
 */
export async function borrarAdjuntos({ tenantId, tipo, id, fileNames }) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("No hay sesión para eliminar el archivo");

  const response = await fetch("/api/files/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ tenantId, tipo, id, fileNames }),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "Error al eliminar el archivo");
  }
}
