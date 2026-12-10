import crypto from 'crypto';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import mongoose from 'mongoose';

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'hotel_owner_private_documents' });

function encryptionKey() {
  const configured = process.env.VENDOR_PII_ENCRYPTION_KEY || '';
  if (!/^[a-f\d]{64}$/i.test(configured)) {
    const error = new Error('Secure owner document storage is not configured. Set VENDOR_PII_ENCRYPTION_KEY to 32 bytes of hex.');
    error.statusCode = 503;
    throw error;
  }
  return Buffer.from(configured, 'hex');
}

export function encryptOwnerPan(pan) {
  return encryptOwnerField(pan);
}

export function encryptOwnerField(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return [iv.toString('hex'), cipher.getAuthTag().toString('hex'), encrypted.toString('hex')].join(':');
}

export function decryptOwnerField(value) {
  const [ivHex, tagHex, dataHex] = String(value || '').split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Encrypted owner field is invalid.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

export function maskEncryptedOwnerPan(encryptedPan) {
  const [ivHex, tagHex, dataHex] = String(encryptedPan || '').split(':');
  if (!ivHex || !tagHex || !dataHex) return '';
  const pan = decryptOwnerField(encryptedPan);
  return `••••••${pan.slice(-4)}`;
}

export function encryptOwnerDocumentBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new Error('Document data must be a buffer.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]);
}

export function decryptOwnerDocumentBuffer(encrypted) {
  if (!Buffer.isBuffer(encrypted) || encrypted.length < 28) throw new Error('Encrypted document data is invalid.');
  const iv = encrypted.subarray(0, 12);
  const authTag = encrypted.subarray(12, 28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
}

export async function storeOwnerDocument(ownerId, file, documentType) {
  if (!file?.buffer || !Buffer.isBuffer(file.buffer)) throw new Error('Uploaded document data is missing.');
  encryptionKey();
  const validSignature = file.mimetype === 'application/pdf'
    ? file.buffer.subarray(0, 5).toString('ascii') === '%PDF-'
    : file.mimetype === 'image/jpeg'
      ? file.buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : file.mimetype === 'image/png'
        ? file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : false;
  if (!validSignature) throw new Error('Document content does not match its file type.');
  const ciphertext = encryptOwnerDocumentBuffer(file.buffer);
  const uploadStream = bucket().openUploadStream(`${crypto.randomUUID()}.encrypted`, {
    metadata: { ownerId: String(ownerId), documentType, encryption: 'aes-256-gcm', originalName: String(file.originalname || 'document').slice(0, 180), contentType: file.mimetype },
  });
  await pipeline(Readable.from([ciphertext]), uploadStream);
  return uploadStream.id;
}

export async function readOwnerDocument(fileId) {
  const [file] = await bucket().find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
  if (!file || file.metadata?.encryption !== 'aes-256-gcm') return null;
  const encrypted = await new Promise((resolve, reject) => {
    const chunks = [];
    bucket().openDownloadStream(file._id).on('data', (chunk) => chunks.push(chunk)).on('error', reject).on('end', () => resolve(Buffer.concat(chunks)));
  });
  return { buffer: decryptOwnerDocumentBuffer(encrypted), contentType: file.metadata.contentType, filename: file.metadata.originalName };
}

export async function deleteOwnerDocuments(fileIds) {
  const grid = bucket();
  await Promise.all(fileIds.map((id) => grid.delete(new mongoose.Types.ObjectId(id)).catch(() => {})));
}
