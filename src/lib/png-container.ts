/**
 * Lossless PNG (Color Type 2 - 8-bit RGB) container for packing and unpacking
 * AES-256-GCM encrypted binary payloads so image hosts like ImgBB accept and
 * store encrypted photos without altering a single byte.
 */

import { unzlibSync } from "fflate";

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const PAYLOAD_MAGIC = new Uint8Array([0x4f, 0x54, 0x45, 0x4e]); // "OTEN"
const HEADER_SIZE = 8; // 4-byte magic + 4-byte big-endian payload byte length

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD_ADLER = 65521;
  let i = 0;
  while (i < bytes.length) {
    const end = Math.min(i + 5552, bytes.length);
    for (; i < end; i++) {
      a += bytes[i];
      b += a;
    }
    a %= MOD_ADLER;
    b %= MOD_ADLER;
  }
  return ((b << 16) | a) >>> 0;
}

function createPngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crcInput = chunk.subarray(4, 8 + data.length);
  view.setUint32(8 + data.length, crc32(crcInput), false);
  return chunk;
}

/**
 * Wraps raw bytes in a valid zlib stream using uncompressed DEFLATE stored blocks.
 * Since AES-GCM ciphertext is indistinguishable from random noise, stored blocks
 * avoid wasted CPU and produce minimal (~0.02%) overhead.
 */
function zlibStore(raw: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  let pos = 0;

  // Zlib header (CM=8 deflate, CINFO=7 32K window, FCHECK makes header % 31 === 0)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let b = 0; b < blockCount; b++) {
    const remaining = raw.length - offset;
    const len = Math.min(MAX_BLOCK, remaining);
    const isFinal = b === blockCount - 1 ? 1 : 0;

    out[pos++] = isFinal; // BFINAL=isFinal, BTYPE=00 (stored)
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;

    if (len > 0) {
      out.set(raw.subarray(offset, offset + len), pos);
      pos += len;
      offset += len;
    }
  }

  const checksum = adler32(raw);
  const view = new DataView(out.buffer);
  view.setUint32(pos, checksum, false);

  return out;
}

/**
 * Packs arbitrary encrypted bytes into a valid 8-bit RGB PNG image.
 */
export function encodeBytesToPng(payload: Uint8Array): Uint8Array {
  const totalBytes = HEADER_SIZE + payload.length;
  const pixelCount = Math.ceil(totalBytes / 3);
  const width = Math.max(1, Math.ceil(Math.sqrt(pixelCount)));
  const height = Math.max(1, Math.ceil(pixelCount / width));

  const packed = new Uint8Array(width * height * 3);
  packed.set(PAYLOAD_MAGIC, 0);
  const headerView = new DataView(packed.buffer);
  headerView.setUint32(4, payload.length, false);
  packed.set(payload, HEADER_SIZE);

  // Build PNG scanlines: 1 filter byte (0 = None) + width * 3 RGB bytes per row
  const rowBytes = width * 3;
  const rawScanlines = new Uint8Array(height * (rowBytes + 1));
  for (let y = 0; y < height; y++) {
    const dst = y * (rowBytes + 1);
    rawScanlines[dst] = 0;
    rawScanlines.set(packed.subarray(y * rowBytes, (y + 1) * rowBytes), dst + 1);
  }

  // IHDR chunk
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // Bit depth: 8
  ihdr[9] = 2; // Color type: 2 (Truecolor RGB)
  ihdr[10] = 0; // Compression: deflate
  ihdr[11] = 0; // Filter: adaptive
  ihdr[12] = 0; // Interlace: none

  const ihdrChunk = createPngChunk("IHDR", ihdr);
  const idatChunk = createPngChunk("IDAT", zlibStore(rawScanlines));
  const iendChunk = createPngChunk("IEND", new Uint8Array(0));

  const png = new Uint8Array(
    PNG_SIGNATURE.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let pos = 0;
  png.set(PNG_SIGNATURE, pos);
  pos += PNG_SIGNATURE.length;
  png.set(ihdrChunk, pos);
  pos += ihdrChunk.length;
  png.set(idatChunk, pos);
  pos += idatChunk.length;
  png.set(iendChunk, pos);

  return png;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

async function inflateZlib(zlibData: Uint8Array): Promise<Uint8Array> {
  try {
    return unzlibSync(zlibData);
  } catch (err) {
    if (typeof DecompressionStream !== "undefined") {
      const copy = new Uint8Array(zlibData.byteLength);
      copy.set(zlibData);
      const decompressedStream = new Blob([copy])
        .stream()
        .pipeThrough(new DecompressionStream("deflate"));
      const buffer = await new Response(decompressedStream).arrayBuffer();
      return new Uint8Array(buffer);
    }
    throw err;
  }
}

/**
 * Decodes an encrypted payload packed inside a lossless PNG (RGB or RGBA).
 */
export async function decodeBytesFromPng(pngBytes: Uint8Array): Promise<Uint8Array> {
  if (pngBytes.length < 24) {
    throw new Error("Encrypted image container is truncated.");
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (pngBytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("Invalid PNG signature on encrypted image.");
    }
  }

  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 2;
  const idatParts: Uint8Array[] = [];
  let idatTotal = 0;

  while (pos + 12 <= pngBytes.length) {
    const length = view.getUint32(pos, false);
    const type = String.fromCharCode(
      pngBytes[pos + 4],
      pngBytes[pos + 5],
      pngBytes[pos + 6],
      pngBytes[pos + 7],
    );
    const dataStart = pos + 8;
    const dataEnd = dataStart + length;

    if (dataEnd + 4 > pngBytes.length) break;

    if (type === "IHDR") {
      width = view.getUint32(dataStart, false);
      height = view.getUint32(dataStart + 4, false);
      colorType = pngBytes[dataStart + 9];
    } else if (type === "IDAT") {
      idatParts.push(pngBytes.subarray(dataStart, dataEnd));
      idatTotal += length;
    } else if (type === "IEND") {
      break;
    }

    pos = dataEnd + 4;
  }

  if (width <= 0 || height <= 0 || idatTotal === 0) {
    throw new Error("Encrypted PNG is missing image data.");
  }

  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (bpp === 0) {
    throw new Error(`Unsupported PNG color type (${colorType}) in encrypted container.`);
  }

  const compressed = new Uint8Array(idatTotal);
  let offset = 0;
  for (const part of idatParts) {
    compressed.set(part, offset);
    offset += part.length;
  }

  const scanlines = await inflateZlib(compressed);
  const stride = width * bpp;
  const reconstructed = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const srcRow = y * (stride + 1);
    const filter = scanlines[srcRow];
    const dstRow = y * stride;

    for (let x = 0; x < stride; x++) {
      const rawByte = scanlines[srcRow + 1 + x];
      const a = x >= bpp ? reconstructed[dstRow + x - bpp] : 0;
      const b = y > 0 ? reconstructed[dstRow - stride + x] : 0;
      const c = y > 0 && x >= bpp ? reconstructed[dstRow - stride + x - bpp] : 0;

      let value = rawByte;
      if (filter === 1) value = (rawByte + a) & 0xff;
      else if (filter === 2) value = (rawByte + b) & 0xff;
      else if (filter === 3) value = (rawByte + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) value = (rawByte + paethPredictor(a, b, c)) & 0xff;

      reconstructed[dstRow + x] = value;
    }
  }

  // Extract RGB bytes (ignoring alpha if CDN converted RGB -> RGBA)
  const rgbBytes =
    bpp === 3
      ? reconstructed
      : (() => {
          const out = new Uint8Array(width * height * 3);
          for (let p = 0; p < width * height; p++) {
            out[p * 3] = reconstructed[p * 4];
            out[p * 3 + 1] = reconstructed[p * 4 + 1];
            out[p * 3 + 2] = reconstructed[p * 4 + 2];
          }
          return out;
        })();

  for (let i = 0; i < PAYLOAD_MAGIC.length; i++) {
    if (rgbBytes[i] !== PAYLOAD_MAGIC[i]) {
      throw new Error("Encrypted image header mismatch (host may have modified image).");
    }
  }

  const payloadLength = new DataView(
    rgbBytes.buffer,
    rgbBytes.byteOffset,
    rgbBytes.byteLength,
  ).getUint32(4, false);

  if (HEADER_SIZE + payloadLength > rgbBytes.length) {
    throw new Error("Encrypted image payload length exceeds container size.");
  }

  return rgbBytes.slice(HEADER_SIZE, HEADER_SIZE + payloadLength);
}
