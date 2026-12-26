// catalog-shrink.js — ปุ่มย่อภาพสินค้าที่อัปโหลดไว้ก่อนมีระบบย่ออัตโนมัติ
import { supabase } from "./supabase-config.js";
import { PRODUCT_MAX_SIDE, shrinkImage, uploadImage } from "./image-upload.js";

const MIN_SAVING = 0.15; // ลดได้น้อยกว่านี้ ใช้ภาพเดิมต่อดีกว่า
const megabytes = bytes => (bytes / 1024 / 1024).toFixed(1);

const btn = document.getElementById('btn-shrink-catalog');
const status = document.getElementById('shrink-status');
let isRunning = false;
let onFinish = () => {};

// ภาพที่ย่อแล้วชื่อขึ้นต้นด้วย product- ส่วนภาพนอก Supabase ย่อให้ไม่ได้
const needsShrink = item => /\/catalog-images\/(?!product-)/.test(item.image || '');
let pending = [];

export function updateShrinkButton(items, reload) {
  onFinish = reload;
  pending = items.filter(needsShrink);
  if (isRunning) return;
  btn.hidden = !pending.length;
  btn.textContent = `ย่อภาพเดิม (${pending.length})`;
}

// คืนจำนวนไบต์ที่ลดได้ 0 = ภาพเล็กอยู่แล้ว
async function shrinkItem(item) {
  const response = await fetch(item.image);
  if (!response.ok) throw new Error(`โหลดภาพไม่สำเร็จ (${response.status})`);
  const original = await response.blob();
  const small = await shrinkImage(original, PRODUCT_MAX_SIDE);
  if (small.size > original.size * (1 - MIN_SAVING)) return 0;

  const image = await uploadImage(small, 'product');
  // เปลี่ยนเฉพาะเมื่อยังเป็นภาพเดิม เผื่อมีคนแก้ภาพสินค้านี้ระหว่างที่กำลังย่อ
  const { error } = await supabase.from('catalog').update({ image }).eq('id', item.id).eq('image', item.image);
  if (error) throw error;
  return original.size - small.size;
}

btn.addEventListener('click', async () => {
  const items = pending;
  if (!confirm(`ย่อภาพสินค้าเดิม ${items.length} ภาพ?\nลูกค้าจะเห็นภาพที่ย่อแล้วทันที ไฟล์ต้นฉบับยังเก็บไว้ใน Supabase`)) return;

  isRunning = true;
  btn.disabled = true;
  let saved = 0, shrunk = 0, failed = 0;
  for (const [i, item] of items.entries()) {
    status.textContent = `กำลังย่อภาพ ${i + 1}/${items.length} อย่าเพิ่งปิดหน้านี้`;
    try {
      const bytes = await shrinkItem(item);
      saved += bytes;
      if (bytes) shrunk++;
    } catch (error) {
      console.error('ย่อภาพไม่สำเร็จ', item.name, error);
      failed++;
    }
  }
  isRunning = false;
  btn.disabled = false;

  const unchanged = items.length - shrunk - failed;
  status.textContent = [
    `ย่อแล้ว ${shrunk} ภาพ เบาลง ${megabytes(saved)} MB`,
    unchanged && `อีก ${unchanged} ภาพเล็กอยู่แล้ว`,
    failed && `ไม่สำเร็จ ${failed} ภาพ กดอีกครั้งเพื่อลองใหม่`,
  ].filter(Boolean).join(' · ');
  onFinish();
});
