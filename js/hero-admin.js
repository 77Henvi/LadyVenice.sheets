// hero-admin.js — จัดการภาพหน้าแรกของ Catalog (อยู่ในหน้า Catalog ของ admin)
import { supabase } from "./supabase-config.js";
import { emptyState, reportError } from "./utils.js";
import { escapeHtml } from "./event-common.js";
import {
  DEFAULT_HERO_IMAGE, HERO_SETTING_KEY, MAX_HERO_IMAGES, fetchHeroImages
} from "./hero-slideshow.js";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_SIDE = 2400; // px พอสำหรับจอใหญ่ ไฟล์จากกล้องจึงไม่ทำให้หน้าเว็บช้า
const QUALITY = 0.82;

const $ = id => document.getElementById(id);

let images = [];
let replacingIndex = null; // index ของภาพที่กำลังจะเปลี่ยน หรือ null = เพิ่มภาพใหม่

async function loadHeroImages() {
  const result = await fetchHeroImages();
  if (result.error) {
    console.error('โหลดภาพหน้าแรกไม่สำเร็จ', result.error);
    const missingTable = ['PGRST205', '42P01'].includes(result.error.code);
    $('hero-list').innerHTML = emptyState(missingTable
      ? 'ยังไม่ได้สร้างตาราง site_settings ใน Supabase<br>ให้รันไฟล์ supabase/site-settings.sql ก่อน'
      : 'โหลดภาพหน้าแรกไม่สำเร็จ กรุณารีเฟรชหน้า');
    $('btn-add-hero').disabled = true;
    return;
  }
  images = result.images;
  renderHeroImages();
}

function renderHeroImages() {
  const isOnlyDefault = images.length === 1 && images[0] === DEFAULT_HERO_IMAGE;

  $('hero-count').textContent = `(${images.length}/${MAX_HERO_IMAGES})`;
  $('btn-add-hero').disabled = images.length >= MAX_HERO_IMAGES;
  $('hero-list').innerHTML = images.map((src, i) => `
    <div class="hero-card" data-index="${i}">
      <img src="${escapeHtml(src)}" alt="ภาพที่ ${i + 1}">
      <span class="hero-card-number">${i + 1}</span>
      <div class="hero-card-actions">
        <button type="button" class="btn-icon" data-action="up" aria-label="เลื่อนภาพที่ ${i + 1} ไปก่อนหน้า" ${i === 0 ? 'disabled' : ''}>←</button>
        <button type="button" class="btn-icon" data-action="down" aria-label="เลื่อนภาพที่ ${i + 1} ไปถัดไป" ${i === images.length - 1 ? 'disabled' : ''}>→</button>
        <button type="button" class="chip" data-action="replace">เปลี่ยน</button>
        <button type="button" class="btn-icon danger" data-action="delete" aria-label="ลบภาพที่ ${i + 1}" ${isOnlyDefault ? 'disabled' : ''}>🗑</button>
      </div>
    </div>`).join('');
}

// บันทึกทันทีทุกครั้งที่เปลี่ยน ถ้าไม่สำเร็จรายการบนจอจะยังเป็นของเดิม
async function saveHeroImages(next) {
  const value = next.length ? next : [DEFAULT_HERO_IMAGE];
  const { error } = await supabase.from('site_settings').upsert({ key: HERO_SETTING_KEY, value });
  if (error) throw error;
  images = value;
}

async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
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
  return webp?.type === 'image/webp' ? webp : encode('image/jpeg');
}

async function uploadHeroImage(file) {
  const blob = await shrinkImage(file);
  if (!blob) throw new Error('แปลงภาพไม่สำเร็จ');
  const path = `hero-${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  const { error } = await supabase.storage.from('catalog-images')
    .upload(path, blob, { contentType: blob.type });
  if (error) throw error;
  return supabase.storage.from('catalog-images').getPublicUrl(path).data.publicUrl;
}

// กันกดซ้ำระหว่างบันทึก ซึ่งจะทำให้ลำดับภาพทับกัน
async function runExclusive(message, failMessage, task) {
  const section = $('hero-section');
  if (section.inert) return;
  section.inert = true;
  $('hero-status').textContent = message;
  try {
    await task();
  } catch (error) {
    reportError(error, failMessage);
  } finally {
    section.inert = false;
    $('hero-status').textContent = '';
    renderHeroImages();
  }
}

function pickFiles(index) {
  replacingIndex = index;
  const input = $('hero-file');
  input.multiple = index === null;
  input.value = '';
  input.click();
}

function addFiles(files) {
  const room = replacingIndex === null ? MAX_HERO_IMAGES - images.length : 1;
  const valid = files.filter(f => f.type.startsWith('image/') && f.size <= MAX_FILE_BYTES);
  if (valid.length < files.length) alert('ข้ามไฟล์ที่ไม่ใช่รูปภาพ หรือใหญ่เกิน 25MB');
  if (valid.length > room) alert(`ใส่ได้สูงสุด ${MAX_HERO_IMAGES} ภาพ จะเพิ่มให้ ${room} ภาพแรกที่เลือก`);
  const accepted = valid.slice(0, room);
  if (!accepted.length) return;

  const index = replacingIndex;
  runExclusive('กำลังอัปโหลด...', 'บันทึกภาพไม่สำเร็จ', async () => {
    const urls = [];
    for (const file of accepted) urls.push(await uploadHeroImage(file));
    await saveHeroImages(index === null ? [...images, ...urls] : images.map((src, i) => (i === index ? urls[0] : src)));
  });
}

$('btn-add-hero').addEventListener('click', () => pickFiles(null));
$('hero-file').addEventListener('change', e => addFiles([...e.target.files]));

$('hero-list').addEventListener('click', e => {
  const action = e.target.closest('button[data-action]')?.dataset.action;
  if (!action) return;
  const index = Number(e.target.closest('.hero-card').dataset.index);
  if (action === 'replace') return pickFiles(index);

  const next = [...images];
  if (action === 'delete') {
    if (!confirm(`เอาภาพที่ ${index + 1} ออกจากหน้าแรก?`)) return;
    next.splice(index, 1);
  } else {
    const swapWith = index + (action === 'up' ? -1 : 1);
    [next[index], next[swapWith]] = [next[swapWith], next[index]];
  }
  runExclusive('กำลังบันทึก...', 'บันทึกไม่สำเร็จ', () => saveHeroImages(next));
});

let loadedForUser = null;
supabase.auth.onAuthStateChange((_event, session) => {
  const userId = session?.user?.id || null;
  if (userId && userId !== loadedForUser) setTimeout(loadHeroImages, 0);
  loadedForUser = userId;
});
