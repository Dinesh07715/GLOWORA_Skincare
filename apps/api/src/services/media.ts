import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp, { type OutputInfo } from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { badRequest } from '../lib/errors.js';
import { Media } from '../models/index.js';

export const cloudinaryConfigured = () => !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
if (cloudinaryConfigured()) cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });

export const uploadDir = path.resolve(env.UPLOAD_DIR);
const upload = (buf: Buffer, resource_type: 'image' | 'video') => new Promise<{ url: string; publicId: string }>((ok, no) => {
  cloudinary.uploader.upload_stream({ folder: 'glowora', resource_type }, (e, r) => (e || !r ? no(e) : ok({ url: r.secure_url, publicId: r.public_id }))).end(buf);
});
async function store(buf: Buffer, ext: string, kind: 'image' | 'video') {
  if (cloudinaryConfigured()) return { ...(await upload(buf, kind)), provider: 'cloudinary' };
  const name = `${randomUUID()}.${ext}`;
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, name), buf);
  return { url: `/media/${name}`, publicId: name, provider: 'local' };
}
/** The file's own bytes decide its type. Images are decoded and re-encoded, which drops metadata and anything hidden in them. */
export async function saveImage(buf: Buffer, name = '', by = '') {
  let out: { data: Buffer; info: OutputInfo };
  try {
    const img = sharp(buf, { limitInputPixels: 50_000_000, failOn: 'error' });
    const meta = await img.metadata();
    if (!['jpeg', 'png', 'webp', 'avif', 'heif', 'gif'].includes(meta.format ?? '')) throw new Error('type');
    out = await img.rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  } catch { throw badRequest('Upload a JPG, PNG, WebP or AVIF image', 'invalid_image'); }
  const s = await store(out.data, 'webp', 'image');
  return Media.create({ ...s, kind: 'image', width: out.info.width, height: out.info.height, bytes: out.info.size, name: path.basename(name).slice(0, 120), by });
}
export async function saveVideo(buf: Buffer, name = '', by = '') {
  const mp4 = buf.subarray(4, 8).toString('latin1') === 'ftyp', webm = buf.subarray(0, 4).toString('hex') === '1a45dfa3';
  if (!mp4 && !webm) throw badRequest('Upload an MP4 or WebM video', 'invalid_video');
  const s = await store(buf, mp4 ? 'mp4' : 'webm', 'video');
  return Media.create({ ...s, kind: 'video', bytes: buf.length, name: path.basename(name).slice(0, 120), by });
}
export async function deleteMedia(m: any) {
  if (m.provider === 'cloudinary') await cloudinary.uploader.destroy(m.publicId, { resource_type: m.kind });
  else await unlink(path.join(uploadDir, path.basename(m.publicId))).catch(() => {});
  await m.deleteOne();
}
