// hero-slideshow.js — ภาพหน้าแรกของ Catalog: ภาพเดียวแสดงนิ่ง หลายภาพเป็น Slideshow
// รายการภาพตั้งค่าได้จากหน้า admin (js/hero-admin.js)
import { supabase } from "./supabase-config.js";

export const HERO_SETTING_KEY = 'hero_images';
export const DEFAULT_HERO_IMAGE = '/images/floral-bg2.webp';
export const MAX_HERO_IMAGES = 4;

const SLIDE_MS = 8000;
const CACHE_KEY = 'heroImage'; // catalog.html อ่านค่านี้ก่อนวาดหน้า ภาพเดิมจึงไม่แว่บขึ้นมา

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function fetchHeroImages() {
  const { data, error } = await supabase
    .from('site_settings').select('value').eq('key', HERO_SETTING_KEY).maybeSingle();
  const saved = Array.isArray(data?.value) ? data.value.filter(Boolean).slice(0, MAX_HERO_IMAGES) : [];
  return { images: saved.length ? saved : [DEFAULT_HERO_IMAGE], error };
}

// คืน null ถ้าภาพโหลดไม่ขึ้น
async function loadSlide(src) {
  const img = new Image();
  img.fetchPriority = 'high'; // มาก่อนภาพสินค้าที่โหลดพร้อมกันหลายสิบภาพ
  img.className = 'hero-slide';
  img.alt = '';
  img.src = src;
  try {
    await img.decode();
    return img;
  } catch {
    console.warn('โหลดภาพหน้าแรกไม่สำเร็จ', src);
    return null;
  }
}

// ภาพใหม่ค่อยๆ ทับภาพเดิม ภาพเดิมยังทึบอยู่ข้างใต้ จึงไม่เห็นพื้นหลังระหว่างเปลี่ยน
async function fadeTo(next, current) {
  current.after(next);
  void next.offsetWidth; // ให้เบราว์เซอร์เริ่มจาก opacity 0 ก่อน
  next.classList.add('-active');
  // รอจนเฟดจบจริง ไม่ใช้เวลาตายตัว เครื่องช้าจะได้ไม่เห็นภาพกระโดด
  const fades = next.getAnimations().filter(animation => animation instanceof CSSTransition);
  await Promise.allSettled(fades.map(fade => fade.finished));
  current.remove();
  current.classList.remove('-active', '-zoom');
}

// entered: promise ที่จบเมื่อลูกค้าเริ่มเห็นภาพหน้าแรก (หลัง intro)
export async function startHeroSlideshow(heroBg, entered) {
  let current = heroBg?.querySelector('.hero-slide');
  if (!current) return;

  let isVisible = false;
  entered.then(() => { isVisible = true; });

  const { images, error } = await fetchHeroImages();
  // โหลดรายการไม่ได้ = แสดงภาพที่มีอยู่ต่อไป
  if (error) console.warn('โหลดรายการภาพหน้าแรกไม่สำเร็จ', error);

  let slides = [current];
  if (!error) {
    slides = images.map(src => (src === current.getAttribute('src') ? current : src));
    if (slides[0] !== current) {
      const first = await loadSlide(images[0]);
      if (first) {
        slides[0] = first;
        if (isVisible) {
          await fadeTo(first, current);
        } else { // intro ยังบังอยู่ เปลี่ยนทันทีได้โดยไม่มีใครเห็น
          first.classList.add('-active');
          current.replaceWith(first);
        }
        current = first;
      }
    }
    if (slides[0] === current) localStorage.setItem(CACHE_KEY, images[0]);
    else localStorage.removeItem(CACHE_KEY);
  }

  await current.decode().catch(() => {});
  document.dispatchEvent(new Event('heroready')); // intro รอสัญญาณนี้ก่อนเปิดฉาก
  if (slides.length < 2) return;

  await entered;
  current.classList.add('-zoom');

  const isOnScreen = () => !document.hidden && window.scrollY < window.innerHeight;
  const hasOthers = () => slides.some(slide => slide !== current);

  // ภาพถัดไปที่โหลดขึ้นจริง ภาพที่เสียถูกตัดออกจากรายการ
  const loadNext = async () => {
    while (hasOthers()) {
      const index = (slides.indexOf(current) + 1) % slides.length;
      const slide = typeof slides[index] === 'string' ? await loadSlide(slides[index]) : slides[index];
      if (slide) {
        slides[index] = slide;
        return slide;
      }
      slides.splice(index, 1);
    }
    return null;
  };

  while (hasOthers()) {
    // โหลดล่วงหน้าทีละภาพระหว่างที่ภาพปัจจุบันยังแสดงอยู่
    const [next] = await Promise.all([loadNext(), wait(SLIDE_MS)]);
    if (!next) return;
    while (!isOnScreen()) await wait(500);

    next.classList.add('-zoom');
    await fadeTo(next, current);
    current = next;
  }
}
