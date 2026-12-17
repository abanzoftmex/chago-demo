import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { db, storage } from "../firebase/firebaseConfig";
import { sendEmailWithRateLimit } from "../utils";
import { transactionService } from "./transactionService";
import { settingsService } from "./settingsService";
import { conceptService } from "./conceptService";
import { providerService } from "./providerService";
import { createEmailTemplate, createAdminPaymentNotificationContent } from "../emailTemplates";

// Helper function to get the correct payments collection path
const getPaymentsCollection = (tenantId = null) => {
  if (tenantId) {
    return `tenants/${tenantId}/payments`;
  }
  return "payments";
};

const COLLECTION_NAME = "payments";
const STORAGE_PATH = "payment-attachments";

/**
 * Lo que de verdad se cobró o pagó en una lista de pagos.
 *
 * Un pago anulado (`voided:true`) lo marcó así el punto de venta al cancelar la
 * venta o el surtido que saldaba. Se conserva como rastro, pero ya no es dinero
 * que se movió, así que no suma — en ningún total que se calcule desde pagos.
 */
export const sumActivePayments = (payments) =>
  (payments || []).reduce((sum, payment) => (payment?.voided === true ? sum : sum + (payment?.amount || 0)), 0);

export const paymentService = {
  // Create a new payment
  async create(paymentData, files = [], tenantId = null) {
    try {
      // Upload files first if any
      const attachments = [];

      if (files && files.length > 0) {
        for (const file of files) {
          const attachment = await this.uploadFile(
            file,
            paymentData.transactionId
          );
          attachments.push(attachment);
        }
      }

      // Create payment document
      const collectionPath = getPaymentsCollection(tenantId);
      const docRef = await addDoc(collection(db, collectionPath), {
        ...paymentData,
        attachments,
        createdAt: serverTimestamp(),
      });

      // Update transaction payment status (don't block if this fails)
      try {
        await this.updateTransactionPaymentStatus(paymentData.transactionId, tenantId);
      } catch (err) {
        console.error("Error updating transaction payment status:", err);
      }

      // Send email notification to admin about new payment
      try {
        // Get transaction details
        const transaction = await transactionService.getById(paymentData.transactionId, tenantId);
        const { adminEmails } = await settingsService.getEmails(tenantId);
        const recipients = Array.isArray(adminEmails) ? adminEmails : [];

        if (recipients.length > 0) {
          // Get concept and provider information if available
          let conceptName = "N/A";
          let providerName = "N/A";
          let providerInfo = "";

          if (transaction) {
            // Get concept name if available
            if (transaction.conceptId) {
              try {
                const concept = await conceptService.getById(transaction.conceptId, tenantId);
                if (concept) conceptName = concept.name;
              } catch (err) {
                console.error("Error getting concept:", err);
              }
            }

            // Get provider name if available
            if (transaction.providerId) {
              try {
                const provider = await providerService.getById(transaction.providerId, tenantId);
                if (provider) {
                  providerName = provider.name;

                  // Add provider bank account info if available
                  if (provider.bankAccounts && provider.bankAccounts.length > 0) {
                    const primaryAccount = provider.bankAccounts[0];
                    providerInfo = `
                    <li>
                      <strong>Cuenta bancaria del proveedor:</strong>
                      <ul>
                        <li>Banco: ${primaryAccount.bank || 'N/A'}</li>
                        <li>Cuenta: ${primaryAccount.accountNumber || 'N/A'}</li>
                        <li>CLABE: ${primaryAccount.clabe || 'N/A'}</li>
                      </ul>
                    </li>`;
                  }
                }
              } catch (err) {
                console.error("Error getting provider:", err);
              }
            }
          }

          // Calculate remaining balance using the total paid amount
          const totalAmount = transaction ? transaction.amount : 0;
          const paymentSummary = await this.getPaymentSummary(paymentData.transactionId, tenantId);
          const totalPaid = paymentSummary.totalPaid; // This includes all payments including current one
          const remainingBalance = paymentSummary.balance; // This is already calculated in getPaymentSummary

          const subject = `Se ha registrado un pago de $${paymentData.amount.toFixed(2)} - ${conceptName}`;

          // Crear el contenido del correo usando el template
          const notesHtml = paymentData.notes ? `<p><strong>Notas:</strong> ${paymentData.notes}</p>` : '';
          const detailUrl = `${process.env.NEXT_PUBLIC_BASE_URL || 'https://santiago-fc.vercel.app'}/admin/transacciones/detalle/${paymentData.transactionId}`;

          // Formatear los detalles del proveedor
          const providerDetails = `
            <li><strong>Proveedor:</strong> ${providerName}</li>
            ${providerInfo}
          `;

          const emailContent = createAdminPaymentNotificationContent({
            amount: paymentData.amount.toFixed(2),
            date: new Date(paymentData.date).toLocaleDateString("es-MX"),
            conceptName,
            providerDetails,
            totalAmount: totalAmount.toFixed(2),
            totalPaid: totalPaid.toFixed(2),
            remainingBalance: remainingBalance.toFixed(2),
            txId: paymentData.transactionId,
            notesHtml,
            detailUrl
          });

          // Aplicar el template completo
          const html = createEmailTemplate({
            title: 'Nuevo Pago Registrado',
            content: emailContent
          });
          for (const to of recipients) {
            try {
              await sendEmailWithRateLimit(to, subject, html, tenantId);
            } catch (e) {
              console.error('Error sending to recipient', to, e);
            }
          }
        }
      } catch (err) {
        console.error("Error sending admin payment notification:", err);
      }

      return { id: docRef.id, ...paymentData, attachments };
    } catch (error) {
      console.error("Error creating payment:", error);
      throw new Error("Error al crear el pago");
    }
  },

  // Get payment by ID
  async getById(id, tenantId = null) {
    try {
      const collectionPath = getPaymentsCollection(tenantId);
      const docRef = doc(db, collectionPath, id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() };
      } else {
        throw new Error("Pago no encontrado");
      }
    } catch (error) {
      console.error("Error getting payment:", error);
      throw new Error("Error al obtener el pago");
    }
  },

  // Get ALL payments for a tenant (para reportes por fecha de pago).
  // Lee la colección completa sin where/orderBy para no requerir índices; el
  // consumidor filtra/ordena en cliente. Cada pago conserva su propio `date`.
  async getAll(tenantId = null) {
    try {
      const collectionPath = getPaymentsCollection(tenantId);
      const querySnapshot = await getDocs(collection(db, collectionPath));
      const payments = [];
      querySnapshot.forEach((docSnap) => {
        payments.push({ id: docSnap.id, ...docSnap.data() });
      });
      return payments;
    } catch (error) {
      console.error("Error getting all payments:", error);
      return [];
    }
  },

  // Get payments by transaction ID
  async getByTransaction(transactionId, tenantId = null) {
    try {
      const collectionPath = getPaymentsCollection(tenantId);
      const q = query(
        collection(db, collectionPath),
        where("transactionId", "==", transactionId),
        orderBy("createdAt", "desc")
      );

      const querySnapshot = await getDocs(q);
      const payments = [];

      querySnapshot.forEach((doc) => {
        payments.push({ id: doc.id, ...doc.data() });
      });

      return payments;
    } catch (error) {
      console.error("Error getting payments by transaction:", error);
      // Retornar array vacío en lugar de error
      return [];
    }
  },

  /**
   * Pagos de VARIAS transacciones de una vez.
   *
   * Las listas de entradas y salidas llamaban a `getByTransaction` dentro de un
   * `Promise.all` sobre la lista entera: con el mes lleno eran cientos de
   * consultas simultáneas contra Firestore, que satura la conexión y hace que la
   * pantalla parezca desconectada.
   *
   * Aquí se agrupa en bloques de 30 (el máximo que admite el operador `in`), lo
   * que deja el coste en ceil(N/30) consultas. Sin `orderBy`: el orden no
   * importa para sumar y evitarlo ahorra un índice compuesto.
   *
   * @param {string[]} transactionIds
   * @param {string|null} tenantId
   * @returns {Promise<Record<string, Array>>} mapa transactionId -> pagos
   */
  async getByTransactions(transactionIds, tenantId = null) {
    const mapa = {};
    const ids = [...new Set((transactionIds || []).filter(Boolean))];
    if (ids.length === 0) return mapa;

    ids.forEach((id) => {
      mapa[id] = [];
    });

    const TAMANO_BLOQUE = 30;
    const bloques = [];
    for (let i = 0; i < ids.length; i += TAMANO_BLOQUE) {
      bloques.push(ids.slice(i, i + TAMANO_BLOQUE));
    }

    const collectionPath = getPaymentsCollection(tenantId);
    await Promise.all(
      bloques.map(async (bloque) => {
        try {
          const snapshot = await getDocs(
            query(
              collection(db, collectionPath),
              where("transactionId", "in", bloque)
            )
          );
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            // El bloque viene de `in`, así que transactionId siempre está en el
            // mapa; el guard es por si un documento llega sin el campo.
            if (mapa[data.transactionId]) {
              mapa[data.transactionId].push({ id: docSnap.id, ...data });
            }
          });
        } catch (error) {
          // Igual que getByTransaction: un bloque que falla deja esas
          // transacciones sin pagos en lugar de tumbar la lista entera.
          console.error("Error getting payments by transactions:", error);
        }
      })
    );

    return mapa;
  },

  // Update payment
  async update(id, updateData, newFiles = [], tenantId = null) {
    try {
      const payment = await this.getById(id, tenantId);
      let attachments = payment.attachments || [];

      // Upload new files if any
      if (newFiles && newFiles.length > 0) {
        for (const file of newFiles) {
          const attachment = await this.uploadFile(file, payment.transactionId);
          attachments.push(attachment);
        }
      }

      const collectionPath = getPaymentsCollection(tenantId);
      const docRef = doc(db, collectionPath, id);
      await updateDoc(docRef, {
        ...updateData,
        attachments,
      });

      // Update transaction payment status
      await this.updateTransactionPaymentStatus(payment.transactionId, tenantId);

      return { id, ...updateData, attachments };
    } catch (error) {
      console.error("Error updating payment:", error);
      throw new Error("Error al actualizar el pago");
    }
  },

  // Delete payment
  async delete(id, tenantId = null) {
    try {
      const payment = await this.getById(id, tenantId);

      // Delete attached files from storage
      if (payment.attachments && payment.attachments.length > 0) {
        for (const attachment of payment.attachments) {
          await this.deleteFile(attachment.fileName, payment.transactionId);
        }
      }

      // Delete payment document
      const collectionPath = getPaymentsCollection(tenantId);
      const docRef = doc(db, collectionPath, id);
      await deleteDoc(docRef);

      // Update transaction payment status
      await this.updateTransactionPaymentStatus(payment.transactionId, tenantId);

      return true;
    } catch (error) {
      console.error("Error deleting payment:", error);
      throw new Error("Error al eliminar el pago");
    }
  },

  // Upload file to Firebase Storage
  async uploadFile(file, transactionId) {
    try {
      console.log("PaymentService - Starting file upload:", {
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        lastModified: file.lastModified,
        isFileInstance: file instanceof File,
        constructor: file.constructor.name
      });

      // Validate file
      const validation = this.validateFile(file);
      if (!validation.isValid) {
        throw new Error(validation.error);
      }

      // Create unique filename
      const timestamp = Date.now();
      const fileName = `${timestamp}_${file.name}`;
      const filePath = `${STORAGE_PATH}/${transactionId}/${fileName}`;

      console.log("PaymentService - Uploading to path:", filePath);

      // Upload file with explicit metadata to ensure proper content type
      const storageRef = ref(storage, filePath);
      const metadata = {
        contentType: file.type || 'application/octet-stream',
        customMetadata: {
          originalFileName: file.name,
          uploadedAt: new Date().toISOString()
        }
      };

      console.log("PaymentService - Upload metadata:", metadata);

      const snapshot = await uploadBytes(storageRef, file, metadata);
      const downloadURL = await getDownloadURL(snapshot.ref);

      console.log("PaymentService - Upload successful:", {
        fileName,
        downloadURL,
        fileType: file.type,
        fileSize: file.size,
        contentType: metadata.contentType
      });

      return {
        fileName,
        fileUrl: downloadURL,
        fileType: file.type,
        fileSize: file.size,
        uploadedAt: new Date(),
      };
    } catch (error) {
      console.error("PaymentService - Error uploading file:", error);
      throw new Error("Error al subir el archivo");
    }
  },

  // Delete file from Firebase Storage
  async deleteFile(fileName, transactionId) {
    try {
      const filePath = `${STORAGE_PATH}/${transactionId}/${fileName}`;
      const storageRef = ref(storage, filePath);
      await deleteObject(storageRef);
      return true;
    } catch (error) {
      console.error("Error deleting file:", error);
      // Don't throw error if file doesn't exist
      if (error.code !== "storage/object-not-found") {
        throw new Error("Error al eliminar el archivo");
      }
      return true;
    }
  },

  // Remove attachment from payment
  async removeAttachment(paymentId, fileName) {
    try {
      const payment = await this.getById(paymentId);

      // Remove attachment from array
      const updatedAttachments = payment.attachments.filter(
        (attachment) => attachment.fileName !== fileName
      );

      // Delete file from storage
      await this.deleteFile(fileName, payment.transactionId);

      // Update payment document
      const docRef = doc(db, COLLECTION_NAME, paymentId);
      await updateDoc(docRef, {
        attachments: updatedAttachments,
      });

      return true;
    } catch (error) {
      console.error("Error removing attachment:", error);
      throw new Error("Error al eliminar el archivo adjunto");
    }
  },

  // Update transaction payment status
  async updateTransactionPaymentStatus(transactionId, tenantId = null) {
    try {
      // Get all payments for this transaction
      const payments = await this.getByTransaction(transactionId, tenantId);

      // Calculate total paid
      const totalPaid = sumActivePayments(payments);

      // Get transaction to get total amount
      const transaction = await transactionService.getById(transactionId, tenantId);

      // Update transaction status
      await transactionService.updatePaymentStatus(
        transactionId,
        totalPaid,
        transaction.amount,
        tenantId
      );

      return { totalPaid, balance: transaction.amount - totalPaid };
    } catch (error) {
      console.error("Error updating transaction payment status:", error);
      // No lanzar error, retornar valores por defecto
      return { totalPaid: 0, balance: 0 };
    }
  },

  // Validate file
  validateFile(file) {
    const maxSize = 5 * 1024 * 1024; // 5MB
    const allowedTypes = ["image/jpeg", "image/png", "application/pdf"];

    if (!file) {
      return { isValid: false, error: "No se ha seleccionado ningún archivo" };
    }

    if (file.size > maxSize) {
      return { isValid: false, error: "El archivo no puede ser mayor a 5MB" };
    }

    if (!allowedTypes.includes(file.type)) {
      return {
        isValid: false,
        error: "Solo se permiten archivos JPG, PNG o PDF",
      };
    }

    return { isValid: true };
  },

  // Validate payment data
  validatePaymentData(paymentData) {
    const errors = {};

    if (!paymentData.transactionId || paymentData.transactionId.trim() === "") {
      errors.transactionId = "ID de transacción es requerido";
    }

    if (!paymentData.amount || paymentData.amount <= 0) {
      errors.amount = "El monto debe ser mayor a 0";
    }

    if (!paymentData.date) {
      errors.date = "La fecha es requerida";
    }

    return {
      isValid: Object.keys(errors).length === 0,
      errors,
    };
  },

  // Get payment summary for transaction
  async getPaymentSummary(transactionId, tenantId = null) {
    try {
      const payments = await this.getByTransaction(transactionId, tenantId);
      const transaction = await transactionService.getById(transactionId, tenantId);

      const totalPaid = sumActivePayments(payments);
      const balance = transaction.amount - totalPaid;

      return {
        totalAmount: transaction.amount,
        totalPaid,
        balance,
        paymentsCount: payments.length,
        status: transaction.status,
        payments,
      };
    } catch (error) {
      console.error("Error getting payment summary:", error);
      // Retornar resumen por defecto en lugar de error
      return {
        totalAmount: 0,
        totalPaid: 0,
        balance: 0,
        paymentsCount: 0,
        status: 'pendiente',
        payments: [],
      };
    }
  },
};
