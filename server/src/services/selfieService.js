/**
 * FILE GUIDE: Validate and compress submitted image evidence on the server. Client-side resizing improves
 * bandwidth but cannot replace server validation.
 */

import sharp from 'sharp';
import { fail } from '../utils/errors.js';

const MAX_INPUT_BYTES = 1200000;
const MAX_PIXELS = 12000000;

/** Decode and verify the claimed image format before generating a private JPEG.
 * Sharp strips metadata by default. The input and decoded pixel caps bound
 * memory usage; merely checking a filename or MIME prefix would not be enough. */
export async function compressSelfie(data) {
  if (typeof data !== 'string' || data.length > 1600100)
    fail(400, 'Invalid or oversized selfie. Retake it.');
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match || match[2].length % 4 !== 0) fail(400, 'A valid check-in selfie is required.');
  const raw = Buffer.from(match[2], 'base64');
  if (!raw.length || raw.length > MAX_INPUT_BYTES || raw.toString('base64') !== match[2]) {
    fail(400, 'Invalid or oversized selfie. Retake it.');
  }
  try {
    const image = sharp(raw, { limitInputPixels: MAX_PIXELS, failOn: 'warning' });
    const metadata = await image.metadata();
    if (metadata.format !== match[1] || (metadata.pages ?? 1) !== 1) {
      throw Error('Unexpected image format or animated image');
    }
    return await image
      .rotate()
      .resize({
        width: 640,
        height: 640,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 75 })
      .toBuffer();
  } catch {
    fail(400, 'Invalid or oversized selfie. Retake it.');
  }
}
