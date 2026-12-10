import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIMES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function detectMimeFromMagicBytes(buf) {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function validateAndStoreImage(dataUrlOrBase64, declaredMime, uploadDir) {
  if (typeof dataUrlOrBase64 !== 'string' || dataUrlOrBase64.length === 0) {
    const err = new Error('Image payload is empty.');
    err.statusCode = 400;
    throw err;
  }

  let base64Part = dataUrlOrBase64.trim();
  let parsedMime = typeof declaredMime === 'string' ? declaredMime.trim().toLowerCase() : '';

  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    base64Part
  );
  if (dataUrlMatch) {
    parsedMime = dataUrlMatch[1].toLowerCase();
    base64Part = dataUrlMatch[2].replace(/\s+/g, '');
  } else {
    base64Part = base64Part.replace(/\s+/g, '');
  }

  if (parsedMime === 'image/jpg') parsedMime = 'image/jpeg';
  if (!ALLOWED_MIMES[parsedMime]) {
    const err = new Error('Only JPG, PNG, and WebP images are supported.');
    err.statusCode = 400;
    throw err;
  }

  // Rough pre-check before decoding
  if (base64Part.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 128) {
    const err = new Error('Image exceeds the 5 MB size limit.');
    err.statusCode = 413;
    throw err;
  }

  const buffer = Buffer.from(base64Part, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    const err = new Error('Image must be non-empty and at most 5 MB.');
    err.statusCode = buffer.length > MAX_IMAGE_BYTES ? 413 : 400;
    throw err;
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || detectedMime !== parsedMime) {
    const err = new Error('Image file signature does not match a valid JPG, PNG, or WebP file.');
    err.statusCode = 400;
    throw err;
  }

  const ext = ALLOWED_MIMES[detectedMime];
  const key = `img_${crypto.randomBytes(16).toString('hex')}.${ext}`;

  fs.mkdirSync(uploadDir, { recursive: true });
  const targetPath = path.join(uploadDir, key);
  fs.writeFileSync(targetPath, buffer, { flag: 'wx' });

  return { key, mime: detectedMime, sizeBytes: buffer.length };
}

export function resolveSafeUploadPath(uploadDir, key) {
  if (typeof key !== 'string' || !/^img_[a-f0-9]{32}\.(jpg|png|webp)$/.test(key)) {
    return null;
  }
  const base = path.resolve(uploadDir);
  const full = path.resolve(base, key);
  if (!full.startsWith(base + path.sep)) {
    return null;
  }
  return full;
}
