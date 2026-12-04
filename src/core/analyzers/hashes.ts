import { createMD5, createSHA1, createSHA256, createSHA512, type IHasher } from 'hash-wasm';
import type { AnalysisStep } from '../engine/step';
import { msg } from '../model/message';
import type { HashAlgorithm } from '../model/report';

const CHUNK = 4 * 1024 * 1024;

const ALGORITHMS: [HashAlgorithm, () => Promise<IHasher>][] = [
  ['MD5', createMD5],
  ['SHA-1', createSHA1],
  ['SHA-256', createSHA256],
  ['SHA-512', createSHA512],
];

export const hashesStep: AnalysisStep = {
  id: 'hashes',
  label: msg('steps.hashes'),
  weight: 8,
  async run(ctx, progress) {
    const { bytes } = ctx;
    const hashers = await Promise.all(ALGORITHMS.map(([, create]) => create()));
    hashers.forEach((h) => h.init());

    for (let offset = 0; offset < bytes.length; offset += CHUNK) {
      const chunk = bytes.subarray(offset, Math.min(bytes.length, offset + CHUNK));
      hashers.forEach((h) => h.update(chunk));
      const fraction = Math.min(1, (offset + chunk.length) / bytes.length);
      progress.report(msg('progress.hashing', { percent: Math.round(fraction * 100) }), fraction);
      await progress.yield();
    }

    ctx.report.hashes = ALGORITHMS.map(([algorithm], i) => ({
      algorithm,
      hex: hashers[i].digest('hex'),
    }));
  },
};

/** SHA-256 de una porción del archivo (para revisiones y adjuntos). */
export async function sha256(data: Uint8Array): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();
  for (let offset = 0; offset < data.length; offset += CHUNK) {
    hasher.update(data.subarray(offset, Math.min(data.length, offset + CHUNK)));
  }
  return hasher.digest('hex');
}
