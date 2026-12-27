import { Platform } from "react-native";
import { File as ExpoFile, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";

import {
  bytesToBase64Url,
  decryptMediaBytes,
  encryptMediaBytes,
  isE2EEKeyMessage,
  isE2EEMessage,
  type E2EEEncryptedMediaMeta,
} from "@/lib/e2ee";
import { decodeBytesFromPng, encodeBytesToPng } from "@/lib/png-container";

export type UploadedMediaType = "image" | "video";

export interface UploadedMediaResult {
  type: UploadedMediaType;
  url: string;
}

export interface ParsedMessageMedia {
  images: string[];
  videos: string[];
  text: string;
}

export interface NativeMediaFile {
  uri: string;
  name: string;
  type: string;
  size: number;
  base64?: string;
  file?: File;
}

export type MediaFileInput = File | NativeMediaFile;

const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB (leaves room under ImgBB 32 MB limit)
const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB (chunked into <=8 MB raw parts for Cloudinary free tier)
const CLOUDINARY_RAW_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB per chunk (< 10 MB Cloudinary raw limit)

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_LOOKUP = (() => {
  const table = new Uint8Array(256);
  table.fill(255);
  for (let i = 0; i < BASE64_CHARS.length; i++) {
    table[BASE64_CHARS.charCodeAt(i)] = i;
  }
  return table;
})();

/**
 * Stack-safe pure-JS Uint8Array -> standard Base64 encoder (safe for multi-MB files on Hermes).
 */
function bytesToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  const parts: string[] = [];
  let chunk = "";

  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < len;
    const hasB2 = i + 2 < len;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    chunk +=
      BASE64_CHARS[(triplet >>> 18) & 63] +
      BASE64_CHARS[(triplet >>> 12) & 63] +
      (hasB1 ? BASE64_CHARS[(triplet >>> 6) & 63] : "=") +
      (hasB2 ? BASE64_CHARS[triplet & 63] : "=");

    if (chunk.length >= 16384) {
      parts.push(chunk);
      chunk = "";
    }
  }

  if (chunk.length > 0) {
    parts.push(chunk);
  }

  return parts.join("");
}

/**
 * Stack-safe pure-JS Base64 (standard or data-URI stripped) -> Uint8Array decoder.
 */
function base64ToBytes(rawInput: string): Uint8Array {
  const commaIdx = rawInput.indexOf(",");
  const stripped = (
    rawInput.startsWith("data:") && commaIdx !== -1
      ? rawInput.slice(commaIdx + 1)
      : rawInput
  ).replace(/[\r\n\s]/g, "");

  if (stripped.length === 0) {
    return new Uint8Array(0);
  }

  let pad = 0;
  if (stripped.endsWith("==")) pad = 2;
  else if (stripped.endsWith("=")) pad = 1;

  const outLen = Math.floor((stripped.length * 3) / 4) - pad;
  const out = new Uint8Array(outLen);
  let outPos = 0;

  for (let i = 0; i < stripped.length; i += 4) {
    const c0 = BASE64_LOOKUP[stripped.charCodeAt(i)] ?? 0;
    const c1 = BASE64_LOOKUP[stripped.charCodeAt(i + 1)] ?? 0;
    const c2 =
      i + 2 < stripped.length && stripped[i + 2] !== "="
        ? (BASE64_LOOKUP[stripped.charCodeAt(i + 2)] ?? 0)
        : 0;
    const c3 =
      i + 3 < stripped.length && stripped[i + 3] !== "="
        ? (BASE64_LOOKUP[stripped.charCodeAt(i + 3)] ?? 0)
        : 0;

    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outPos < outLen) out[outPos++] = (triplet >>> 16) & 0xff;
    if (outPos < outLen) out[outPos++] = (triplet >>> 8) & 0xff;
    if (outPos < outLen) out[outPos++] = triplet & 0xff;
  }

  return out;
}

function isWebFile(input: MediaFileInput): input is File {
  return typeof File !== "undefined" && input instanceof File;
}

function getFileType(input: MediaFileInput): string {
  return input.type || "";
}

function getFileName(input: MediaFileInput): string {
  return input.name || "attachment";
}

function getFileSize(input: MediaFileInput): number {
  return input.size || 0;
}

function extensionFromMime(
  mimeType: string,
  mediaType: "image" | "video",
): string {
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("png")) return "png";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("gif")) return "gif";
  if (lower.includes("heic")) return "heic";
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webm")) return "webm";
  if (lower.includes("quicktime") || lower.includes("mov")) return "mov";
  if (lower.includes("mp4")) return "mp4";
  return mediaType === "image" ? "jpg" : "mp4";
}

function sanitizeFilenameSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 48);
}

function downloadViaXhrArrayBuffer(rawUrl: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", rawUrl);
    xhr.responseType = "arraybuffer";

    xhr.onload = () => {
      if (
        (xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300)) &&
        xhr.response
      ) {
        resolve(new Uint8Array(xhr.response as ArrayBuffer));
        return;
      }
      reject(new Error(`Could not read media (${xhr.status}).`));
    };

    xhr.onerror = () => {
      reject(new Error("Network error while reading media."));
    };

    xhr.send();
  });
}

async function readMediaInputBytes(input: MediaFileInput): Promise<Uint8Array> {
  if (isWebFile(input)) {
    return new Uint8Array(await input.arrayBuffer());
  }

  if (input.file) {
    return new Uint8Array(await input.file.arrayBuffer());
  }

  if (input.base64 && input.base64.length > 0) {
    const decoded = base64ToBytes(input.base64);
    if (decoded.byteLength > 0) {
      return decoded;
    }
  }

  if (input.uri.startsWith("data:")) {
    const decoded = base64ToBytes(input.uri);
    if (decoded.byteLength > 0) {
      return decoded;
    }
  }

  if (Platform.OS !== "web") {
    const localFile = new ExpoFile(input.uri);

    try {
      const bytes = await localFile.bytes();
      if (bytes.byteLength > 0) {
        return new Uint8Array(bytes);
      }
    } catch {
      // Try base64 read below
    }

    try {
      const b64 = await localFile.base64();
      const decoded = base64ToBytes(b64);
      if (decoded.byteLength > 0) {
        return decoded;
      }
    } catch {
      // Try XHR arraybuffer below
    }

    return downloadViaXhrArrayBuffer(input.uri);
  }

  const response = await fetch(input.uri);
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

async function writeBytesToCacheFile(
  fileName: string,
  bytes: Uint8Array,
): Promise<ExpoFile> {
  const target = new ExpoFile(Paths.cache, fileName);
  target.create({ overwrite: true });

  try {
    await target.write(bytes);
    if (target.exists && target.info().size === bytes.byteLength) {
      return target;
    }
  } catch {
    // Fall back to explicit base64 write below
  }

  await target.write(bytesToBase64(bytes), { encoding: "base64" });
  return target;
}

async function appendBinaryPart(
  formData: FormData,
  fieldName: string,
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
): Promise<() => void> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);

  if (Platform.OS === "web" && typeof File !== "undefined") {
    const fileObj = new File([copy], fileName, { type: mimeType });
    formData.append(fieldName, fileObj);
    return () => {};
  }

  const uniqueName = `ot-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${sanitizeFilenameSegment(fileName)}`;
  const tempFile = await writeBytesToCacheFile(uniqueName, copy);

  formData.append(fieldName, {
    uri: tempFile.uri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);

  return () => {
    try {
      if (tempFile.exists) {
        tempFile.delete();
      }
    } catch {
      // Ignore temp cleanup errors
    }
  };
}

function uploadFormDataWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(Math.min(99, Math.max(0, percent)));
        }
      };
    }

    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        // Handled below
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed) {
        onProgress?.(100);
        resolve(parsed as T);
        return;
      }

      const errorMessage =
        (parsed as { error?: { message?: string }; message?: string } | null)
          ?.error?.message ??
        (parsed as { message?: string } | null)?.message ??
        `Upload failed with status ${xhr.status}`;

      reject(new Error(errorMessage));
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading media."));
    };

    xhr.onabort = () => {
      reject(new Error("Upload was cancelled."));
    };

    xhr.send(formData);
  });
}

interface ImgBBResponse {
  success: boolean;
  data?: {
    url?: string;
    display_url?: string;
  };
  error?: {
    message?: string;
  };
}

interface CloudinaryUploadResponse {
  secure_url?: string;
  url?: string;
  error?: {
    message?: string;
  };
}

/**
 * Encrypts a photo with AES-256-GCM, packs the ciphertext into a lossless
 * 8-bit RGB PNG container, and uploads the encrypted PNG to ImgBB.
 */
export async function uploadEncryptedPhotoToImgBB(
  file: MediaFileInput,
  onProgress?: (percent: number) => void,
): Promise<E2EEEncryptedMediaMeta> {
  const apiKey = (
    process.env.EXPO_PUBLIC_IMGBB_API_KEY ??
    process.env.NEXT_PUBLIC_IMGBB_API_KEY
  )?.trim();
  if (!apiKey) {
    throw new Error(
      "ImgBB API key is not configured (EXPO_PUBLIC_IMGBB_API_KEY).",
    );
  }

  const fileType = getFileType(file);
  const fileSize = getFileSize(file);
  const fileName = getFileName(file);

  if (!fileType.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }

  if (fileSize > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("Encrypted photo size must be 20 MB or less.");
  }

  onProgress?.(5);
  const rawBytes = await readMediaInputBytes(file);
  if (rawBytes.byteLength < 16) {
    throw new Error(
      `Could not read image data (${rawBytes.byteLength} bytes). Please try selecting the photo again.`,
    );
  }

  if (rawBytes.byteLength > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("Encrypted photo size must be 20 MB or less.");
  }

  const { ciphertext, fileKey, iv, sha256 } = await encryptMediaBytes(rawBytes);

  onProgress?.(15);
  const pngBytes = encodeBytesToPng(ciphertext);

  const formData = new FormData();
  formData.append("key", apiKey);
  formData.append("name", "ot-encrypted-photo");

  let cleanupTemp = () => {};
  if (Platform.OS === "web") {
    cleanupTemp = await appendBinaryPart(
      formData,
      "image",
      pngBytes,
      "ot-encrypted-photo.png",
      "image/png",
    );
  } else {
    // ImgBB API natively accepts raw base64 PNG strings, avoiding React Native
    // multipart FormData `{ uri }` serialization quirks across Android/iOS.
    formData.append("image", bytesToBase64(pngBytes));
  }

  let response: ImgBBResponse;
  try {
    response = await uploadFormDataWithProgress<ImgBBResponse>(
      "https://api.imgbb.com/1/upload",
      formData,
      (uploadPct) => {
        onProgress?.(15 + Math.round(uploadPct * 0.85));
      },
    );
  } finally {
    cleanupTemp();
  }

  // IMPORTANT: Use `data.url` (original lossless PNG), NOT `display_url` which may resize.
  const imageUrl = response.data?.url ?? response.data?.display_url;
  if (!response.success || !imageUrl) {
    throw new Error(
      response.error?.message ?? "Failed to upload encrypted photo to ImgBB.",
    );
  }

  return {
    mediaType: "image",
    url: imageUrl,
    fileKey,
    iv,
    sha256,
    mimeType: fileType || "image/jpeg",
    fileName,
    size: rawBytes.byteLength,
    container: "png-rgb",
  };
}

/**
 * Encrypts a video with AES-256-GCM and uploads the encrypted binary payload
 * to Cloudinary's raw upload endpoint. Files larger than 8 MB are automatically
 * split into <=8 MB encrypted chunks to stay within Cloudinary's 10 MB raw limit.
 */
export async function uploadEncryptedVideoToCloudinary(
  file: MediaFileInput,
  onProgress?: (percent: number) => void,
): Promise<E2EEEncryptedMediaMeta> {
  const cloudName = (
    process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME ??
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  )?.trim();
  const uploadPreset = (
    process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET ??
    process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET
  )?.trim();

  if (!cloudName || !uploadPreset) {
    throw new Error(
      "Cloudinary is not configured (EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME / EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET).",
    );
  }

  const fileType = getFileType(file);
  const fileSize = getFileSize(file);
  const fileName = getFileName(file);

  if (!fileType.startsWith("video/")) {
    throw new Error("Please select a valid video file.");
  }

  if (fileSize > MAX_VIDEO_SIZE_BYTES) {
    throw new Error("Video size must be 100 MB or less.");
  }

  onProgress?.(5);
  const rawBytes = await readMediaInputBytes(file);
  if (rawBytes.byteLength < 16) {
    throw new Error(
      `Could not read video data (${rawBytes.byteLength} bytes). Please try selecting the video again.`,
    );
  }

  if (rawBytes.byteLength > MAX_VIDEO_SIZE_BYTES) {
    throw new Error("Video size must be 100 MB or less.");
  }

  const { ciphertext, fileKey, iv, sha256 } = await encryptMediaBytes(rawBytes);

  onProgress?.(15);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/raw/upload`;
  const totalBytes = ciphertext.byteLength;
  const totalChunks = Math.max(
    1,
    Math.ceil(totalBytes / CLOUDINARY_RAW_CHUNK_BYTES),
  );
  const chunkUrls: string[] = [];

  for (let index = 0; index < totalChunks; index++) {
    const start = index * CLOUDINARY_RAW_CHUNK_BYTES;
    const end = Math.min(totalBytes, start + CLOUDINARY_RAW_CHUNK_BYTES);
    const slice = ciphertext.subarray(start, end);

    const chunkName =
      totalChunks > 1
        ? `ot-encrypted-video.part${index + 1}of${totalChunks}.otenc`
        : "ot-encrypted-video.otenc";

    const formData = new FormData();
    const cleanupChunk = await appendBinaryPart(
      formData,
      "file",
      slice,
      chunkName,
      "application/octet-stream",
    );
    formData.append("upload_preset", uploadPreset);

    const uploadedSoFar = start;
    const chunkSize = slice.byteLength;

    let response: CloudinaryUploadResponse;
    try {
      response = await uploadFormDataWithProgress<CloudinaryUploadResponse>(
        endpoint,
        formData,
        (chunkPct) => {
          const overallBytes = uploadedSoFar + (chunkSize * chunkPct) / 100;
          const overallRatio = totalBytes > 0 ? overallBytes / totalBytes : 1;
          onProgress?.(Math.min(99, 15 + Math.round(overallRatio * 85)));
        },
      );
    } finally {
      cleanupChunk();
    }

    const chunkUrl = response.secure_url ?? response.url;
    if (!chunkUrl) {
      throw new Error(
        response.error?.message ??
          "Failed to upload encrypted video to Cloudinary.",
      );
    }

    chunkUrls.push(chunkUrl);
  }

  onProgress?.(100);

  return {
    mediaType: "video",
    url: chunkUrls[0],
    chunkUrls: chunkUrls.length > 1 ? chunkUrls : undefined,
    fileKey,
    iv,
    sha256,
    mimeType: fileType || "video/mp4",
    fileName,
    size: rawBytes.byteLength,
    container: "raw",
  };
}

export async function uploadEncryptedChatAttachment(
  file: MediaFileInput,
  onProgress?: (percent: number) => void,
): Promise<E2EEEncryptedMediaMeta> {
  const fileType = getFileType(file);

  if (fileType.startsWith("image/")) {
    return uploadEncryptedPhotoToImgBB(file, onProgress);
  }

  if (fileType.startsWith("video/")) {
    return uploadEncryptedVideoToCloudinary(file, onProgress);
  }

  throw new Error("Only photo and video attachments are supported.");
}

const decryptedMediaCache = new Map<string, Blob>();
const decryptedMediaUriCache = new Map<string, string>();
const cachedNativeFiles = new Map<string, ExpoFile>();
const MAX_MEDIA_CACHE_ITEMS = 40;

export function clearDecryptedMediaCache(): void {
  if (Platform.OS === "web" && typeof URL !== "undefined") {
    for (const uri of decryptedMediaUriCache.values()) {
      if (uri.startsWith("blob:")) {
        URL.revokeObjectURL(uri);
      }
    }
  } else {
    for (const file of cachedNativeFiles.values()) {
      try {
        if (file.exists) {
          file.delete();
        }
      } catch {
        // Ignore cleanup errors
      }
    }
    cachedNativeFiles.clear();
  }

  decryptedMediaCache.clear();
  decryptedMediaUriCache.clear();
}

async function downloadEncryptedUrlBytes(rawUrl: string): Promise<Uint8Array> {
  if (Platform.OS !== "web") {
    const tempName = `ot-dl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.bin`;
    const tempDest = new ExpoFile(Paths.cache, tempName);
    try {
      const downloaded = await ExpoFile.downloadFileAsync(rawUrl, tempDest, {
        idempotent: true,
      });
      const bytes = await downloaded.bytes();
      if (bytes.byteLength > 0) {
        return new Uint8Array(bytes);
      }
      const b64 = await downloaded.base64();
      const decoded = base64ToBytes(b64);
      if (decoded.byteLength > 0) {
        return decoded;
      }
    } catch {
      // Fallback to native XHR arraybuffer below
    } finally {
      try {
        if (tempDest.exists) {
          tempDest.delete();
        }
      } catch {
        // Ignore temp cleanup errors
      }
    }

    return downloadViaXhrArrayBuffer(rawUrl);
  }

  const response = await fetch(rawUrl);
  if (!response.ok) {
    throw new Error(`Could not download encrypted media (${response.status}).`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function fetchAndDecryptMediaBytes(
  meta: E2EEEncryptedMediaMeta,
): Promise<Uint8Array> {
  const urls =
    meta.chunkUrls && meta.chunkUrls.length > 0 ? meta.chunkUrls : [meta.url];

  let downloadedBytes: Uint8Array;
  if (urls.length === 1) {
    downloadedBytes = await downloadEncryptedUrlBytes(urls[0]);
  } else {
    const parts = await Promise.all(
      urls.map((chunkUrl) => downloadEncryptedUrlBytes(chunkUrl)),
    );
    const totalLength = parts.reduce((sum, part) => sum + part.byteLength, 0);
    downloadedBytes = new Uint8Array(totalLength);
    let offset = 0;
    for (const part of parts) {
      downloadedBytes.set(part, offset);
      offset += part.byteLength;
    }
  }

  const ciphertext =
    meta.container === "png-rgb"
      ? await decodeBytesFromPng(downloadedBytes)
      : downloadedBytes;

  const plaintext = await decryptMediaBytes(
    ciphertext,
    meta.fileKey,
    meta.iv,
    meta.sha256,
  );

  if (plaintext.byteLength < 16) {
    throw new Error(
      "This encrypted attachment is empty or corrupted. Please re-send it.",
    );
  }

  return plaintext;
}

/**
 * Fetches an encrypted media payload (including multi-chunk encrypted videos),
 * unpacks the PNG container if needed, verifies SHA-256, and decrypts it.
 */
export async function fetchAndDecryptMedia(
  meta: E2EEEncryptedMediaMeta,
): Promise<Blob> {
  const cached = decryptedMediaCache.get(meta.sha256);
  if (cached) {
    return cached;
  }

  const plaintext = await fetchAndDecryptMediaBytes(meta);

  const plainCopy = new Uint8Array(plaintext.byteLength);
  plainCopy.set(plaintext);

  const blob = new Blob([plainCopy], { type: meta.mimeType });

  if (decryptedMediaCache.size >= MAX_MEDIA_CACHE_ITEMS) {
    const oldestKey = decryptedMediaCache.keys().next().value;
    if (oldestKey) {
      decryptedMediaCache.delete(oldestKey);
    }
  }
  decryptedMediaCache.set(meta.sha256, blob);

  return blob;
}

/**
 * Fetches and decrypts encrypted media into a displayable URI for React Native
 * Image / Video components (blob URL on web, real local `file://` cache URI on native).
 */
export async function fetchAndDecryptMediaUri(
  meta: E2EEEncryptedMediaMeta,
): Promise<string> {
  const cached = decryptedMediaUriCache.get(meta.sha256);
  if (cached) {
    if (Platform.OS === "web") {
      return cached;
    }
    const existingNative = cachedNativeFiles.get(meta.sha256);
    if (existingNative?.exists) {
      return cached;
    }
    decryptedMediaUriCache.delete(meta.sha256);
    cachedNativeFiles.delete(meta.sha256);
  }

  let uri: string;
  if (Platform.OS === "web" && typeof URL !== "undefined") {
    const blob = await fetchAndDecryptMedia(meta);
    uri = URL.createObjectURL(blob);
  } else {
    const plaintext = await fetchAndDecryptMediaBytes(meta);
    const ext = extensionFromMime(meta.mimeType, meta.mediaType);
    const safeHash = sanitizeFilenameSegment(meta.sha256);
    const cacheFile = await writeBytesToCacheFile(
      `ot-media-${safeHash}.${ext}`,
      plaintext,
    );
    cachedNativeFiles.set(meta.sha256, cacheFile);
    uri = cacheFile.uri;
  }

  if (decryptedMediaUriCache.size >= MAX_MEDIA_CACHE_ITEMS) {
    const oldestKey = decryptedMediaUriCache.keys().next().value;
    if (oldestKey) {
      const oldUri = decryptedMediaUriCache.get(oldestKey);
      if (Platform.OS === "web" && oldUri?.startsWith("blob:")) {
        URL.revokeObjectURL(oldUri);
      } else {
        const oldFile = cachedNativeFiles.get(oldestKey);
        try {
          if (oldFile?.exists) oldFile.delete();
        } catch {
          // Ignore cleanup errors
        }
        cachedNativeFiles.delete(oldestKey);
      }
      decryptedMediaUriCache.delete(oldestKey);
    }
  }

  decryptedMediaUriCache.set(meta.sha256, uri);
  return uri;
}

export interface DownloadMediaOptions {
  uri: string;
  mediaType: "image" | "video";
  fileName?: string;
  mimeType?: string;
}

export interface DownloadMediaResult {
  method: "gallery" | "share" | "browser";
  message: string;
}

function buildDownloadFileName(
  mediaType: "image" | "video",
  fileName?: string,
  mimeType?: string,
): string {
  const ext = extensionFromMime(mimeType ?? "", mediaType);
  const rawBase = fileName?.trim()
    ? sanitizeFilenameSegment(fileName.trim())
    : `ot-chat-${mediaType}-${Date.now()}.${ext}`;

  return rawBase.includes(".") ? rawBase : `${rawBase}.${ext}`;
}

/**
 * Downloads/saves a photo or video (decrypted local URI or remote URL) to the
 * user's device:
 * - Web: Triggers a direct browser file download with the original filename.
 * - Expo (iOS / Android): Saves directly to the device Photos / Gallery via
 *   `expo-media-library`, falling back to the native Save/Share sheet via
 *   `expo-sharing` if gallery permission is denied or restricted.
 */
export async function downloadMediaToDevice({
  uri,
  mediaType,
  fileName,
  mimeType,
}: DownloadMediaOptions): Promise<DownloadMediaResult> {
  const safeName = buildDownloadFileName(mediaType, fileName, mimeType);
  const resolvedMime =
    mimeType || (mediaType === "video" ? "video/mp4" : "image/jpeg");

  if (Platform.OS === "web") {
    if (typeof document === "undefined") {
      throw new Error("Downloads are not supported in this environment.");
    }

    let downloadHref = uri;
    let createdBlobUrl: string | null = null;

    if (uri.startsWith("http://") || uri.startsWith("https://")) {
      try {
        const res = await fetch(uri);
        if (res.ok) {
          const blob = await res.blob();
          createdBlobUrl = URL.createObjectURL(blob);
          downloadHref = createdBlobUrl;
        }
      } catch {
        // Cross-origin fallback: link directly to the URL
      }
    }

    const link = document.createElement("a");
    link.href = downloadHref;
    link.download = safeName;
    if (downloadHref.startsWith("http://") || downloadHref.startsWith("https://")) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (createdBlobUrl) {
      setTimeout(() => URL.revokeObjectURL(createdBlobUrl!), 5000);
    }

    return {
      method: "browser",
      message: `${mediaType === "video" ? "Video" : "Photo"} download started.`,
    };
  }

  let localUri = uri;
  let tempFileToDelete: ExpoFile | null = null;

  try {
    if (uri.startsWith("http://") || uri.startsWith("https://")) {
      const dest = new ExpoFile(
        Paths.cache,
        `ot-save-${Date.now()}-${safeName}`,
      );
      const downloaded = await ExpoFile.downloadFileAsync(uri, dest, {
        idempotent: true,
      });
      localUri = downloaded.uri;
      tempFileToDelete = dest;
    } else if (uri.startsWith("data:")) {
      const decoded = base64ToBytes(uri);
      const dest = await writeBytesToCacheFile(
        `ot-save-${Date.now()}-${safeName}`,
        decoded,
      );
      localUri = dest.uri;
      tempFileToDelete = dest;
    }

    // 1. Try saving directly to Photos / Gallery
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true, [
        mediaType === "video" ? "video" : "photo",
      ]);

      if (permission.granted) {
        await MediaLibrary.Asset.create(localUri);
        return {
          method: "gallery",
          message:
            mediaType === "video"
              ? "Video saved to gallery."
              : "Photo saved to gallery.",
        };
      }
    } catch {
      // Fall back to native share/save sheet below
    }

    // 2. Fallback to native Save/Share sheet (works in Expo Go without full gallery permission)
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(localUri, {
        mimeType: resolvedMime,
        dialogTitle:
          mediaType === "video" ? "Save or Share Video" : "Save or Share Photo",
      });
      return {
        method: "share",
        message: "Opened save/share options.",
      };
    }

    throw new Error(
      "Permission to save to photo library was denied and sharing is unavailable.",
    );
  } finally {
    if (tempFileToDelete) {
      try {
        if (tempFileToDelete.exists) {
          tempFileToDelete.delete();
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export { bytesToBase64Url };

/* ============================================================================
 * Legacy unencrypted media helpers (for rendering older pre-E2EE messages)
 * ========================================================================== */

const URL_REGEX = /https?:\/\/[^\s]+/gi;

function isImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (host === "i.ibb.co" || host.endsWith(".ibb.co")) {
      return true;
    }

    if (host === "res.cloudinary.com" && pathname.includes("/image/upload/")) {
      return true;
    }

    return /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(pathname);
  } catch {
    return false;
  }
}

function isVideoUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (host === "res.cloudinary.com" && pathname.includes("/video/upload/")) {
      return true;
    }

    return /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(pathname);
  } catch {
    return false;
  }
}

export function parseMessageMedia(content: string): ParsedMessageMedia {
  if (!content) {
    return { images: [], videos: [], text: "" };
  }

  const images: string[] = [];
  const videos: string[] = [];

  const remainingText = content
    .replace(URL_REGEX, (match) => {
      const cleaned = match.replace(/[),.;!?]+$/, "");

      if (isVideoUrl(cleaned)) {
        if (!videos.includes(cleaned)) {
          videos.push(cleaned);
        }
        return "";
      }

      if (isImageUrl(cleaned)) {
        if (!images.includes(cleaned)) {
          images.push(cleaned);
        }
        return "";
      }

      return match;
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    images,
    videos,
    text: remainingText,
  };
}

export function getMessagePreviewText(content: string): string {
  if (isE2EEKeyMessage(content)) {
    return "End-to-end encryption initialized";
  }

  if (isE2EEMessage(content)) {
    return "Encrypted message";
  }

  const { images, videos, text } = parseMessageMedia(content);

  if (videos.length > 0) {
    return text ? `Video · ${text}` : "Video";
  }

  if (images.length > 0) {
    return text ? `Photo · ${text}` : "Photo";
  }

  return content;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
