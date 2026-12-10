import sharp from 'sharp';
import * as tf from '@tensorflow/tfjs';
import { load } from '@tensorflow-models/mobilenet';

let model;

async function embed(pixels) {
  if (process.env.FOUNDLY_DISABLE_MOBILENET === 'true') return null;
  model ??= load({
    version: 2,
    alpha: 1,
    requestInit: { signal: AbortSignal.timeout(15_000) },
  }).catch(() => {
    model = undefined;
    return null;
  });
  const mobilenet = await model;
  if (!mobilenet) return null;
  const vector = tf.tidy(() => mobilenet.infer(tf.tensor3d(pixels, [224, 224, 3], 'int32'), true));
  try {
    return Array.from(await vector.data());
  } finally {
    vector.dispose();
  }
}

export async function describePhoto(file) {
  const image = sharp(file, { limitInputPixels: 25_000_000 }).rotate().flatten({ background: '#fff' }).toColourspace('srgb');
  const [small, pixels] = await Promise.all([
    image.clone().resize(9, 8, { fit: 'fill' }).greyscale().raw().toBuffer(),
    image.resize(224, 224, { fit: 'contain', background: '#fff' }).raw().toBuffer(),
  ]);
  let hash = '';
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      hash += small[y * 9 + x] > small[y * 9 + x + 1] ? '1' : '0';
    }
  }
  return { hash, embedding: await embed(Int32Array.from(pixels)).catch(() => null) };
}

export function comparePhotos(left, right) {
  if (!left || !right) return null;
  let equal = 0;
  for (let i = 0; i < 64; i += 1) equal += Number(left.hash[i] === right.hash[i]);
  const perceptual = Math.max(0, (equal / 64 - 0.5) * 2);
  const a = left.embedding;
  const b = right.embedding;
  if (!a || !b || a.length !== b.length) return Math.round(perceptual * 100);
  let dot = 0;
  let squaredA = 0;
  let squaredB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    squaredA += a[i] ** 2;
    squaredB += b[i] ** 2;
  }
  const semantic = Math.max(0, Math.min(1, dot / (Math.sqrt(squaredA * squaredB) || 1)));
  return Math.round((semantic * 0.7 + perceptual * 0.3) * 100);
}
