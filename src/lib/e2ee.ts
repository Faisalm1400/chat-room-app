/**
 * Cross-platform End-to-End Encryption (E2EE) engine supporting BOTH Web & Expo (iOS / Android):
 * - Key exchange: ECDH P-256 (NIST prime256v1) with standard 91-byte SPKI public keys
 * - Key derivation: HKDF-SHA256 bound to conversationId ("ot-chat-e2ee-v1")
 * - Message encryption: AES-256-GCM with per-message random 96-bit IV + conversationId AAD
 * - Media encryption: Per-file random AES-256-GCM key + SHA-256 integrity hash
 *
 * Private key storage (STRICTLY ON-DEVICE — NEVER sent to or stored in the backend database):
 * - Expo (iOS / Android): Hardware-backed Keychain / Keystore via `expo-secure-store`
 * - Web (HTTPS / localhost): Non-extractable Web Crypto `CryptoKey` stored in browser `IndexedDB`
 * - Both engines produce 100% bit-for-bit interoperable wire envelopes and media ciphertexts.
 */

import { Platform } from "react-native";
import * as ExpoCrypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { p256 } from "@noble/curves/nist.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { gcm } from "@noble/ciphers/aes.js";

export const E2EE_KEY_PREFIX = "OT_E2EE_KEY:v1:";
export const E2EE_MSG_PREFIX = "OT_E2EE_MSG:v1:";

// ASN.1 DER SubjectPublicKeyInfo (SPKI) prefix for uncompressed NIST P-256 (prime256v1) public keys.
// Matches Web Crypto API's `crypto.subtle.exportKey("spki", ...)` byte-for-byte.
const P256_SPKI_PREFIX = new Uint8Array([
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
]);

export type E2EEPrivateKey = CryptoKey | Uint8Array;
export type E2EEPublicKey = CryptoKey | Uint8Array;
export type E2EEConversationKey = CryptoKey | Uint8Array;

export interface E2EEEncryptedMediaMeta {
  mediaType: "image" | "video";
  url: string;
  chunkUrls?: string[]; // Used for chunked encrypted uploads (e.g. >8MB videos on Cloudinary free raw tier)
  fileKey: string; // base64url 32-byte AES-256-GCM key
  iv: string; // base64url 12-byte IV
  sha256: string; // base64url SHA-256 digest of encrypted bytes
  mimeType: string;
  fileName: string;
  size: number;
  container: "png-rgb" | "raw";
}

export interface E2EEPlaintextPayload {
  v: 1;
  kind: "text" | "media";
  text?: string;
  media?: E2EEEncryptedMediaMeta;
}

export interface E2EEKeyAnnouncement {
  v: 1;
  uid: string;
  kid: string;
  pub: string; // base64url SPKI ECDH P-256 public key
}

export interface E2EEEncryptedEnvelope {
  v: 1;
  sk: string; // sender key id
  pk: string; // peer key id
  iv: string; // base64url 12-byte IV
  ct: string; // base64url AES-256-GCM ciphertext + auth tag
}

export interface StoredIdentityKey {
  keyId: string;
  publicKeySpki: string; // base64url
  publicKey: E2EEPublicKey;
  privateKey: E2EEPrivateKey;
  createdAt: number;
}

export interface E2EEEngineInfo {
  backend: "webcrypto" | "expo-noble";
  cryptoLabel: string;
  storageLabel: string;
}

interface PersistedWebKeyRecord {
  id: string;
  userId: string;
  keyId: string;
  publicKeySpki: string;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  createdAt: number;
  isCurrent: boolean;
}

interface PersistedNativeKeyRecord {
  keyId: string;
  publicKeySpki: string;
  privateKeyB64: string;
  createdAt: number;
  isCurrent: boolean;
}

const DB_NAME = "ot-chat-e2ee-v1";
const STORE_NAME = "identity_keys";
const SECURE_INDEX_PREFIX = "ot_e2ee_idx_";
const SECURE_KEY_PREFIX = "ot_e2ee_k_";
const WEB_FALLBACK_PREFIX = "ot-chat-e2ee-local:";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// In-memory fallback if device storage is unavailable (never persisted to any remote database)
const memoryWebKeyStore = new Map<string, PersistedWebKeyRecord>();
const memoryNativeKeyStore = new Map<string, PersistedNativeKeyRecord[]>();

function hasNativeWebCrypto(): boolean {
  return (
    Platform.OS === "web" &&
    typeof globalThis !== "undefined" &&
    Boolean(globalThis.crypto?.subtle) &&
    typeof globalThis.crypto.getRandomValues === "function"
  );
}

function isCryptoKeyObject(value: unknown): value is CryptoKey {
  return (
    typeof CryptoKey !== "undefined" &&
    value instanceof CryptoKey
  );
}

export function getE2EEEngineInfo(): E2EEEngineInfo {
  if (hasNativeWebCrypto()) {
    return {
      backend: "webcrypto",
      cryptoLabel: "Web Crypto API (SubtleCrypto)",
      storageLabel: "On-device IndexedDB (non-extractable)",
    };
  }

  return {
    backend: "expo-noble",
    cryptoLabel:
      Platform.OS === "web"
        ? "Noble P-256 / AES-GCM (Web Fallback)"
        : "Expo Crypto + Noble P-256 / AES-GCM",
    storageLabel:
      Platform.OS === "web"
        ? "On-device Browser Storage (local only)"
        : "On-device Keychain / Keystore (SecureStore)",
  };
}

/**
 * Returns true on both Web (Web Crypto or Noble fallback) and Expo (iOS/Android via Expo Crypto + Noble).
 */
export function isE2EECryptoAvailable(): boolean {
  return true;
}

/**
 * Preserved export name for backwards compatibility with existing callers.
 * True on both Web and Expo native platforms.
 */
export function isWebCryptoAvailable(): boolean {
  return isE2EECryptoAvailable();
}

export function randomBytes(length: number): Uint8Array {
  if (
    typeof globalThis !== "undefined" &&
    typeof globalThis.crypto?.getRandomValues === "function"
  ) {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }

  return new Uint8Array(ExpoCrypto.getRandomBytes(length));
}

export function randomUuid(): string {
  if (
    typeof globalThis !== "undefined" &&
    typeof globalThis.crypto?.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }

  if (typeof ExpoCrypto.randomUUID === "function") {
    return ExpoCrypto.randomUUID();
  }

  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLength));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function encodeUncompressedP256ToSpki(uncompressedPub65: Uint8Array): Uint8Array {
  if (uncompressedPub65.length !== 65 || uncompressedPub65[0] !== 0x04) {
    throw new Error("Expected 65-byte uncompressed NIST P-256 public key.");
  }
  const spki = new Uint8Array(P256_SPKI_PREFIX.length + uncompressedPub65.length);
  spki.set(P256_SPKI_PREFIX, 0);
  spki.set(uncompressedPub65, P256_SPKI_PREFIX.length);
  return spki;
}

function decodeSpkiToUncompressedP256(spkiBytes: Uint8Array): Uint8Array {
  if (spkiBytes.length !== P256_SPKI_PREFIX.length + 65) {
    throw new Error("Invalid NIST P-256 SPKI public key length.");
  }
  for (let i = 0; i < P256_SPKI_PREFIX.length; i++) {
    if (spkiBytes[i] !== P256_SPKI_PREFIX[i]) {
      throw new Error("Unsupported SPKI header (expected ECDH P-256).");
    }
  }
  const raw = spkiBytes.slice(P256_SPKI_PREFIX.length);
  if (raw[0] !== 0x04) {
    throw new Error("Expected uncompressed P-256 public key point.");
  }
  return raw;
}

/* ============================================================================
 * Web IndexedDB storage (local browser only — never touches backend DB)
 * ========================================================================== */

function openKeyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("by_user", "userId", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getAllWebUserKeyRecords(
  userId: string,
): Promise<PersistedWebKeyRecord[]> {
  const db = await openKeyDb();
  if (!db) {
    return Array.from(memoryWebKeyStore.values()).filter(
      (r) => r.userId === userId,
    );
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const index = store.index("by_user");
      const req = index.getAll(userId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as PersistedWebKeyRecord[]) ?? []);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

async function saveWebKeyRecord(record: PersistedWebKeyRecord): Promise<void> {
  memoryWebKeyStore.set(record.id, record);

  const db = await openKeyDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/* ============================================================================
 * Expo SecureStore / Local Device Key Storage (Keychain / Keystore)
 * Keys are strictly device-local and NEVER sent to or stored in any database.
 * ========================================================================== */

function sanitizeStoreSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
}

function getSecureIndexKey(userId: string): string {
  return `${SECURE_INDEX_PREFIX}${sanitizeStoreSegment(userId)}`;
}

function getSecureRecordKey(userId: string, keyId: string): string {
  return `${SECURE_KEY_PREFIX}${sanitizeStoreSegment(userId)}_${sanitizeStoreSegment(keyId)}`;
}

async function canUseExpoSecureStore(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

function hasWebLocalStorage(): boolean {
  return (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined"
  );
}

async function getAllNativeUserKeyRecords(
  userId: string,
): Promise<PersistedNativeKeyRecord[]> {
  if (await canUseExpoSecureStore()) {
    try {
      const indexRaw = await SecureStore.getItemAsync(getSecureIndexKey(userId));
      if (!indexRaw) {
        return memoryNativeKeyStore.get(userId) ?? [];
      }

      const keyIds = JSON.parse(indexRaw) as string[];
      if (!Array.isArray(keyIds) || keyIds.length === 0) {
        return [];
      }

      const records: PersistedNativeKeyRecord[] = [];
      for (const kid of keyIds) {
        const recRaw = await SecureStore.getItemAsync(
          getSecureRecordKey(userId, kid),
        );
        if (!recRaw) continue;
        try {
          const parsed = JSON.parse(recRaw) as PersistedNativeKeyRecord;
          if (parsed?.keyId && parsed?.privateKeyB64 && parsed?.publicKeySpki) {
            records.push(parsed);
          }
        } catch {
          // Ignore malformed local entry
        }
      }

      memoryNativeKeyStore.set(userId, records);
      return records;
    } catch {
      return memoryNativeKeyStore.get(userId) ?? [];
    }
  }

  if (hasWebLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(`${WEB_FALLBACK_PREFIX}${userId}`);
      if (!raw) return memoryNativeKeyStore.get(userId) ?? [];
      const parsed = JSON.parse(raw) as PersistedNativeKeyRecord[];
      if (Array.isArray(parsed)) {
        memoryNativeKeyStore.set(userId, parsed);
        return parsed;
      }
    } catch {
      // Fall back to in-memory store
    }
  }

  return memoryNativeKeyStore.get(userId) ?? [];
}

async function saveNativeKeyRecord(
  userId: string,
  record: PersistedNativeKeyRecord,
): Promise<void> {
  const current = await getAllNativeUserKeyRecords(userId);
  const next = [
    ...current.filter((item) => item.keyId !== record.keyId),
    record,
  ];
  memoryNativeKeyStore.set(userId, next);

  if (await canUseExpoSecureStore()) {
    try {
      await SecureStore.setItemAsync(
        getSecureRecordKey(userId, record.keyId),
        JSON.stringify(record),
      );
      await SecureStore.setItemAsync(
        getSecureIndexKey(userId),
        JSON.stringify(next.map((item) => item.keyId)),
      );
      return;
    } catch {
      // In-memory store already updated
      return;
    }
  }

  if (hasWebLocalStorage()) {
    try {
      window.localStorage.setItem(
        `${WEB_FALLBACK_PREFIX}${userId}`,
        JSON.stringify(next),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
}

/* ============================================================================
 * Hashing & Key ID
 * ========================================================================== */

export async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
  if (hasNativeWebCrypto()) {
    const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(data));
    return new Uint8Array(digest);
  }

  return new Uint8Array(sha256(data));
}

export async function computeKeyId(publicKeySpkiBytes: Uint8Array): Promise<string> {
  const hash = await sha256Bytes(publicKeySpkiBytes);
  return Array.from(hash.subarray(0, 6))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/* ============================================================================
 * Identity Key Generation & Loading (Web Crypto + Expo Noble)
 * ========================================================================== */

async function generateWebIdentityKeyRecord(
  userId: string,
): Promise<PersistedWebKeyRecord> {
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    false, // Private key is non-extractable
    ["deriveKey", "deriveBits"],
  );

  const spkiBuffer = await crypto.subtle.exportKey("spki", keyPair.publicKey);
  const spkiBytes = new Uint8Array(spkiBuffer);
  const keyId = await computeKeyId(spkiBytes);
  const publicKeySpki = bytesToBase64Url(spkiBytes);

  return {
    id: `${userId}:${keyId}`,
    userId,
    keyId,
    publicKeySpki,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    createdAt: Date.now(),
    isCurrent: true,
  };
}

async function generateNativeIdentityKeyRecord(): Promise<PersistedNativeKeyRecord> {
  const seedLen = p256.lengths.seed ?? 48;
  const seed = randomBytes(seedLen);
  const privateKeyBytes = p256.utils.randomSecretKey(seed);
  const uncompressedPub = p256.getPublicKey(privateKeyBytes, false);
  const spkiBytes = encodeUncompressedP256ToSpki(uncompressedPub);
  const keyId = await computeKeyId(spkiBytes);
  const publicKeySpki = bytesToBase64Url(spkiBytes);

  return {
    keyId,
    publicKeySpki,
    privateKeyB64: bytesToBase64Url(privateKeyBytes),
    createdAt: Date.now(),
    isCurrent: true,
  };
}

function hydrateNativeStoredKey(rec: PersistedNativeKeyRecord): StoredIdentityKey {
  const privateKey = base64UrlToBytes(rec.privateKeyB64);
  const publicKey = decodeSpkiToUncompressedP256(
    base64UrlToBytes(rec.publicKeySpki),
  );
  return {
    keyId: rec.keyId,
    publicKeySpki: rec.publicKeySpki,
    publicKey,
    privateKey,
    createdAt: rec.createdAt,
  };
}

/**
 * Loads all on-device identity keys for `userId` and ensures a current active
 * ECDH P-256 keypair exists. Private keys never leave the device.
 */
export async function getOrCreateIdentityKeys(userId: string): Promise<{
  current: StoredIdentityKey;
  byKeyId: Map<string, StoredIdentityKey>;
}> {
  if (hasNativeWebCrypto()) {
    const existing = await getAllWebUserKeyRecords(userId);
    let currentRecord =
      existing.find((r) => r.isCurrent) ??
      existing.sort((a, b) => b.createdAt - a.createdAt)[0];

    if (!currentRecord) {
      currentRecord = await generateWebIdentityKeyRecord(userId);
      await saveWebKeyRecord(currentRecord);
      existing.push(currentRecord);
    }

    const byKeyId = new Map<string, StoredIdentityKey>();
    for (const rec of existing) {
      byKeyId.set(rec.keyId, {
        keyId: rec.keyId,
        publicKeySpki: rec.publicKeySpki,
        publicKey: rec.publicKey,
        privateKey: rec.privateKey,
        createdAt: rec.createdAt,
      });
    }

    return {
      current: byKeyId.get(currentRecord.keyId)!,
      byKeyId,
    };
  }

  const existing = await getAllNativeUserKeyRecords(userId);
  let currentRecord =
    existing.find((r) => r.isCurrent) ??
    [...existing].sort((a, b) => b.createdAt - a.createdAt)[0];

  if (!currentRecord) {
    currentRecord = await generateNativeIdentityKeyRecord();
    await saveNativeKeyRecord(userId, currentRecord);
    existing.push(currentRecord);
  }

  const byKeyId = new Map<string, StoredIdentityKey>();
  for (const rec of existing) {
    byKeyId.set(rec.keyId, hydrateNativeStoredKey(rec));
  }

  return {
    current: byKeyId.get(currentRecord.keyId)!,
    byKeyId,
  };
}

/**
 * Rotates the user's on-device ECDH P-256 keypair while retaining older private
 * keys locally so historical messages remain readable.
 */
export async function rotateIdentityKey(
  userId: string,
): Promise<StoredIdentityKey> {
  if (hasNativeWebCrypto()) {
    const existing = await getAllWebUserKeyRecords(userId);
    for (const rec of existing) {
      if (rec.isCurrent) {
        await saveWebKeyRecord({ ...rec, isCurrent: false });
      }
    }

    const next = await generateWebIdentityKeyRecord(userId);
    await saveWebKeyRecord(next);

    return {
      keyId: next.keyId,
      publicKeySpki: next.publicKeySpki,
      publicKey: next.publicKey,
      privateKey: next.privateKey,
      createdAt: next.createdAt,
    };
  }

  const existing = await getAllNativeUserKeyRecords(userId);
  for (const rec of existing) {
    if (rec.isCurrent) {
      await saveNativeKeyRecord(userId, { ...rec, isCurrent: false });
    }
  }

  const next = await generateNativeIdentityKeyRecord();
  await saveNativeKeyRecord(userId, next);
  return hydrateNativeStoredKey(next);
}

/* ============================================================================
 * Peer Key Import & Shared Conversation Key Derivation
 * ========================================================================== */

export async function importPeerPublicKey(
  publicKeySpki: string,
): Promise<E2EEPublicKey> {
  const spkiBytes = base64UrlToBytes(publicKeySpki);

  if (hasNativeWebCrypto()) {
    return crypto.subtle.importKey(
      "spki",
      toArrayBuffer(spkiBytes),
      { name: "ECDH", namedCurve: "P-256" },
      true,
      [],
    );
  }

  return decodeSpkiToUncompressedP256(spkiBytes);
}

/**
 * Derives a conversation-bound AES-256-GCM key using ECDH P-256 + HKDF-SHA256.
 * Bit-for-bit identical between Web Crypto and Expo/Noble.
 */
export async function deriveConversationKey(
  myPrivateKey: E2EEPrivateKey,
  peerPublicKey: E2EEPublicKey,
  conversationId: string,
): Promise<E2EEConversationKey> {
  if (
    hasNativeWebCrypto() &&
    isCryptoKeyObject(myPrivateKey) &&
    isCryptoKeyObject(peerPublicKey)
  ) {
    const sharedBits = await crypto.subtle.deriveBits(
      { name: "ECDH", public: peerPublicKey },
      myPrivateKey,
      256,
    );

    const hkdfKey = await crypto.subtle.importKey(
      "raw",
      sharedBits,
      { name: "HKDF" },
      false,
      ["deriveKey"],
    );

    return crypto.subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(textEncoder.encode(conversationId)),
        info: toArrayBuffer(textEncoder.encode("ot-chat-e2ee-v1")),
      },
      hkdfKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }

  if (
    !(myPrivateKey instanceof Uint8Array) ||
    !(peerPublicKey instanceof Uint8Array)
  ) {
    throw new Error("Incompatible ECDH key representation for derivation.");
  }

  // Noble `getSharedSecret(..., false)` returns 65-byte uncompressed point `0x04 || X(32) || Y(32)`.
  // Web Crypto `deriveBits(256)` outputs the 32-byte X-coordinate (`slice(1, 33)`).
  const sharedPoint = p256.getSharedSecret(myPrivateKey, peerPublicKey, false);
  const sharedX = sharedPoint.slice(1, 33);

  const derived = hkdf(
    sha256,
    sharedX,
    textEncoder.encode(conversationId),
    textEncoder.encode("ot-chat-e2ee-v1"),
    32,
  );

  return new Uint8Array(derived);
}

/* ============================================================================
 * Wire Format Helpers
 * ========================================================================== */

export function isE2EEKeyMessage(content: string | null | undefined): boolean {
  return typeof content === "string" && content.startsWith(E2EE_KEY_PREFIX);
}

export function isE2EEMessage(content: string | null | undefined): boolean {
  return typeof content === "string" && content.startsWith(E2EE_MSG_PREFIX);
}

export function encodeKeyAnnouncement(announcement: E2EEKeyAnnouncement): string {
  const jsonBytes = textEncoder.encode(JSON.stringify(announcement));
  return `${E2EE_KEY_PREFIX}${bytesToBase64Url(jsonBytes)}`;
}

export function parseKeyAnnouncement(
  content: string,
): E2EEKeyAnnouncement | null {
  if (!isE2EEKeyMessage(content)) return null;
  try {
    const raw = content.slice(E2EE_KEY_PREFIX.length);
    const json = textDecoder.decode(base64UrlToBytes(raw));
    const parsed = JSON.parse(json) as Partial<E2EEKeyAnnouncement>;
    if (
      parsed.v === 1 &&
      typeof parsed.uid === "string" &&
      typeof parsed.kid === "string" &&
      typeof parsed.pub === "string"
    ) {
      return parsed as E2EEKeyAnnouncement;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseEncryptedEnvelope(
  content: string,
): E2EEEncryptedEnvelope | null {
  if (!isE2EEMessage(content)) return null;
  try {
    const raw = content.slice(E2EE_MSG_PREFIX.length);
    const json = textDecoder.decode(base64UrlToBytes(raw));
    const parsed = JSON.parse(json) as Partial<E2EEEncryptedEnvelope>;
    if (
      parsed.v === 1 &&
      typeof parsed.sk === "string" &&
      typeof parsed.pk === "string" &&
      typeof parsed.iv === "string" &&
      typeof parsed.ct === "string"
    ) {
      return parsed as E2EEEncryptedEnvelope;
    }
    return null;
  } catch {
    return null;
  }
}

/* ============================================================================
 * AES-256-GCM Message Encryption & Decryption
 * ========================================================================== */

export async function encryptMessagePayload(
  payload: E2EEPlaintextPayload,
  aesKey: E2EEConversationKey,
  conversationId: string,
  senderKeyId: string,
  peerKeyId: string,
): Promise<string> {
  const iv = randomBytes(12);
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const aad = textEncoder.encode(conversationId);

  let cipherBytes: Uint8Array;

  if (hasNativeWebCrypto() && isCryptoKeyObject(aesKey)) {
    const cipherBuffer = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
      },
      aesKey,
      toArrayBuffer(plaintext),
    );
    cipherBytes = new Uint8Array(cipherBuffer);
  } else if (aesKey instanceof Uint8Array) {
    cipherBytes = gcm(aesKey, iv, aad).encrypt(plaintext);
  } else {
    throw new Error("Invalid AES-256-GCM conversation key.");
  }

  const envelope: E2EEEncryptedEnvelope = {
    v: 1,
    sk: senderKeyId,
    pk: peerKeyId,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(cipherBytes),
  };

  return `${E2EE_MSG_PREFIX}${bytesToBase64Url(
    textEncoder.encode(JSON.stringify(envelope)),
  )}`;
}

export async function decryptMessagePayload(
  envelope: E2EEEncryptedEnvelope,
  aesKey: E2EEConversationKey,
  conversationId: string,
): Promise<E2EEPlaintextPayload> {
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  const aad = textEncoder.encode(conversationId);

  let plainBytes: Uint8Array;

  if (hasNativeWebCrypto() && isCryptoKeyObject(aesKey)) {
    const plainBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
      },
      aesKey,
      toArrayBuffer(ct),
    );
    plainBytes = new Uint8Array(plainBuffer);
  } else if (aesKey instanceof Uint8Array) {
    plainBytes = gcm(aesKey, iv, aad).decrypt(ct);
  } else {
    throw new Error("Invalid AES-256-GCM conversation key.");
  }

  return JSON.parse(textDecoder.decode(plainBytes)) as E2EEPlaintextPayload;
}

/* ============================================================================
 * AES-256-GCM Media Encryption & Decryption
 * ========================================================================== */

/**
 * Encrypts binary media file bytes with a fresh random AES-256-GCM key and
 * returns ciphertext + key material + SHA-256 integrity hash.
 */
export async function encryptMediaBytes(fileBytes: Uint8Array): Promise<{
  ciphertext: Uint8Array;
  fileKey: string;
  iv: string;
  sha256: string;
}> {
  const rawKey = randomBytes(32);
  const iv = randomBytes(12);

  let ciphertext: Uint8Array;

  if (hasNativeWebCrypto()) {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      toArrayBuffer(rawKey),
      { name: "AES-GCM" },
      false,
      ["encrypt"],
    );

    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      cryptoKey,
      toArrayBuffer(fileBytes),
    );
    ciphertext = new Uint8Array(encryptedBuffer);
  } else {
    ciphertext = gcm(rawKey, iv).encrypt(fileBytes);
  }

  const digest = await sha256Bytes(ciphertext);

  return {
    ciphertext,
    fileKey: bytesToBase64Url(rawKey),
    iv: bytesToBase64Url(iv),
    sha256: bytesToBase64Url(digest),
  };
}

/**
 * Verifies SHA-256 integrity and decrypts AES-256-GCM encrypted media bytes.
 */
export async function decryptMediaBytes(
  ciphertext: Uint8Array,
  fileKey: string,
  iv: string,
  expectedSha256: string,
): Promise<Uint8Array> {
  const actualDigest = bytesToBase64Url(await sha256Bytes(ciphertext));
  if (actualDigest !== expectedSha256) {
    throw new Error("Encrypted media integrity check failed (SHA-256 mismatch).");
  }

  const rawKey = base64UrlToBytes(fileKey);
  const ivBytes = base64UrlToBytes(iv);

  if (hasNativeWebCrypto()) {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      toArrayBuffer(rawKey),
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );

    const plainBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(ivBytes) },
      cryptoKey,
      toArrayBuffer(ciphertext),
    );

    return new Uint8Array(plainBuffer);
  }

  return gcm(rawKey, ivBytes).decrypt(ciphertext);
}
