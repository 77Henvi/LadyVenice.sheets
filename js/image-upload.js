// image-upload.js — ย่อภาพแล้วอัปโหลดขึ้น Supabase (ภาพสินค้า ภาพ Event และภาพหน้าแรกใช้ร่วมกัน)
import { supabase } from "./supabase-config.js";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const PRODUCT_MAX_SIDE = 1600; // px ยังคมตอนลูกค้ากดดูภาพเต็ม

const BUCKET = 'catalog-images';
const QUALITY = 0.82;
const ONE_YEAR = '31536000'; // ชื่อไฟล์ไม่ซ้ำกัน เบราว์เซอร์จึงจำภาพไว้ได้นาน
const EXTENSIONS = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

export const isUsableImage = file => file.type in EXTENSIONS && file.size <= MAX_FILE_BYTES;

export async function shrinkImage(file, maxSide) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // ภาพโปร่งใสจะได้ไม่กลายเป็นพื้นดำเมื่อเป็น JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, QUALITY));
  const webp = await encode('image/webp');
  // Safari สร้าง WebP ไม่ได้และจะคืน PNG ขนาดใหญ่มาแทน
  const result = webp?.type === 'image/webp' ? webp : await encode('image/jpeg');
  if (!result) throw new Error('แปลงภาพไม่สำเร็จ');

  // ภาพที่เล็กและบีบมาดีอยู่แล้ว บีบซ้ำมีแต่เสียความคม
  return scale === 1 && result.size >= file.size ? file : result;
}

export async function uploadImage(blob, prefix) {
  const path = `${prefix}-${crypto.randomUUID()}.${EXTENSIONS[blob.type]}`;
  const { error } = await supabase.storage.from(BUCKET)
    .upload(path, blob, { contentType: blob.type, cacheControl: ONE_YEAR });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
