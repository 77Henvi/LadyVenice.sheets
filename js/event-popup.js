// event-popup.js — ป้อปอัพสมุด Event พิเศษ ขึ้นหลังเปิดหน้า Catalog หลัก
import { supabase } from "./supabase-config.js";
import { createBook } from "./flip-motion.js";
import { applyCoverTheme, escapeHtml, fitCoverText, liveEvents } from "./event-common.js";

const SHOW_DELAY = 900;       // ให้ลูกค้าเห็นหน้าหลักก่อนแวบหนึ่ง
const IMAGE_TIMEOUT = 4000;
const CLOSE_DURATION = 600;   // ต้องตรงกับ transition ของ .event-popup ใน catalog.css
const PETAL_COUNT = 16;

const TEXT = {
  th: { open: 'เปิดดูคอลเล็กชัน', close: 'ปิด', prev: 'ก่อนหน้า', next: 'ถัดไป' },
  en: { open: 'View the collection', close: 'Close', prev: 'Previous', next: 'Next' },
};

const icon = path => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

// ?preview_event=<id> ใช้จากปุ่ม "ดูตัวอย่าง" ใน admin
// ลูกค้าทั่วไปเปิดลิงก์นี้กับ Event ที่ยังไม่เปิดไม่ได้ เพราะ RLS กันไว้
const previewId = new URLSearchParams(location.search).get('preview_event');

// Event ทั้งหมดที่ลูกค้าดูได้ตอนนี้ อันแรกคืออันที่ขึ้นป้อปอัพ
export async function fetchEvents() {
  const query = supabase.from('events').select('*');
  const { data, error } = await (previewId ? query.eq('id', previewId) : query.eq('enabled', true));
  if (error) {
    console.warn('โหลด Event ไม่สำเร็จ', error);
    return [];
  }
  if (previewId) return (data || []).filter(event => event.items?.length);
  return liveEvents(data || []);
}

function waitForIntro() {
  const intro = document.getElementById('introScreen');
  const isDone = () => !intro || getComputedStyle(intro).display === 'none';
  if (isDone()) return Promise.resolve();

  return new Promise(resolve => {
    const observer = new MutationObserver(() => {
      if (!isDone()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(intro, { attributes: true, attributeFilter: ['style'] });
  });
}

function preload(src) {
  if (!src) return Promise.resolve();
  return Promise.race([
    new Promise(resolve => {
      const img = new Image();
      img.onload = img.onerror = resolve;
      img.src = src;
    }),
    new Promise(resolve => setTimeout(resolve, IMAGE_TIMEOUT)),
  ]);
}

// ข้อความจากฟอร์ม admin ต้อง escape ก่อนส่งให้ตัว render ที่ต่อ HTML ตรงๆ
function escapeItem(item) {
  const escapeAll = list => (Array.isArray(list) ? list.map(escapeHtml) : []);
  return {
    name:    escapeHtml(item.name),
    name_en: escapeHtml(item.name_en),
    price:   escapeHtml(item.price),
    desc:    escapeHtml(item.desc),
    desc_en: escapeHtml(item.desc_en),
    image:   escapeHtml(item.image),
    flowers: escapeAll(item.flowers),
    sizes:   escapeAll(item.sizes),
  };
}

function coverHtml(event) {
  const subtitle = escapeHtml(event.cover_subtitle);
  return `
    <div class="page cover-page event-cover" data-index="cover">
      <div class="cover-inner-border">
        <div class="event-cover-text">
          <h2 class="cover-title">${escapeHtml(event.cover_title)}</h2>
          ${subtitle ? `<p class="event-cover-subtitle">${subtitle}</p>` : ''}
        </div>
      </div>
    </div>
  `;
}

// Event ในรูปแบบเล่มของ book-shelf.js
export function eventBook(event) {
  return {
    title: event.cover_title,
    items: event.items.map(escapeItem),
    coverHtml: coverHtml(event),
    color: event.cover_color,
    textColor: event.cover_text_color,
  };
}

function petalsHtml() {
  const random = (min, max) => (min + Math.random() * (max - min)).toFixed(2);
  return Array.from({ length: PETAL_COUNT }, () => {
    const duration = random(9, 17);
    return `<i style="left:${random(0, 100)}%;--size:${random(9, 19)}px;--sway:${random(-90, 90)}px;`
      + `--spin:${random(240, 720)}deg;--alpha:${random(0.35, 0.8)};`
      + `animation-duration:${duration}s;animation-delay:-${random(0, duration)}s"></i>`;
  }).join('');
}

function bookSize() {
  const isMobile = window.innerWidth < 768;
  const maxWidth = isMobile ? window.innerWidth - 56 : 400;
  const maxHeight = window.innerHeight * (isMobile ? 0.64 : 0.68);
  const width = Math.floor(Math.min(maxWidth, maxHeight * 0.8));
  return { width, height: Math.floor(width * 1.25), isMobile };
}

function openPopup(event, { renderPage, bindZoom }) {
  const lang = window.currentLang === 'en' ? 'en' : 'th';
  const text = TEXT[lang];
  const { width, height, isMobile } = bookSize();
  const { items } = eventBook(event);

  const popup = document.createElement('div');
  popup.className = 'event-popup -intro';
  popup.tabIndex = -1;
  popup.lang = lang;
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-modal', 'true');
  popup.setAttribute('aria-label', event.cover_title);
  applyCoverTheme(popup, event.cover_color, event.cover_text_color);
  popup.innerHTML = `
    <div class="event-glow" aria-hidden="true"></div>
    <div class="event-petals" aria-hidden="true">${petalsHtml()}</div>
    <div class="event-stage" style="width:${width}px">
      <div class="event-rise">
        <div class="event-float">
          <div class="event-book">
            ${coverHtml(event)}
            ${items.map((item, i) => renderPage({ ...item, realIndex: i })).join('')}
          </div>
        </div>
      </div>
      <div class="event-controls">
        <button type="button" class="event-open">${text.open}</button>
        <div class="event-nav">
          <button type="button" class="event-nav-btn" data-turn="prev" aria-label="${text.prev}">${icon('<polyline points="15 18 9 12 15 6"/>')}</button>
          <span class="event-page-indicator"></span>
          <button type="button" class="event-nav-btn" data-turn="next" aria-label="${text.next}">${icon('<polyline points="9 18 15 12 9 6"/>')}</button>
        </div>
      </div>
      <button type="button" class="event-close" aria-label="${text.close}">${icon('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>')}</button>
    </div>
  `;

  const previousFocus = document.activeElement;
  document.body.appendChild(popup);
  document.documentElement.classList.add('event-popup-open');

  // กันโฟกัสและการกดหลุดไปหน้าหลัก ยกเว้นตัวดูรูปเต็มที่เปิดซ้อนจากสมุดได้
  const background = [...document.body.children]
    .filter(el => el !== popup && el.id !== 'imageModal' && !el.inert);
  background.forEach(el => { el.inert = true; });

  const book = popup.querySelector('.event-book');
  const pageFlip = createBook(book, { width, height, isMobile });
  bindZoom(book);
  fitCoverText(book.querySelector('.event-cover-text'), book.querySelector('.cover-title'));

  const indicator = popup.querySelector('.event-page-indicator');
  const nextBtn = popup.querySelector('[data-turn="next"]');
  const updateControls = index => {
    popup.classList.toggle('-reading', index > 0);
    if (index > 0) popup.classList.remove('-intro'); // แสดงชื่อปกแบบค่อยๆ ปรากฏเฉพาะครั้งแรก
    indicator.textContent = `${Math.max(index, 1)} / ${event.items.length}`;
    nextBtn.setAttribute('aria-disabled', String(index >= event.items.length));
  };
  updateControls(0);
  pageFlip.on('flip', e => updateControls(e.data));

  let isClosing = false;
  const close = () => {
    if (isClosing) return;
    isClosing = true;
    document.removeEventListener('keydown', onKeydown);
    background.forEach(el => { el.inert = false; });
    document.documentElement.classList.remove('event-popup-open');
    popup.classList.remove('-open');
    previousFocus?.focus?.({ preventScroll: true });

    setTimeout(() => {
      // PageFlip ไม่มีคำสั่งหยุด render loop จึงต้องทำให้ว่างก่อนทำลาย
      pageFlip.getRender().render = () => {};
      pageFlip.destroy();
      popup.remove();
    }, CLOSE_DURATION);
  };

  const onKeydown = e => {
    const imageModal = document.getElementById('imageModal');
    if (e.key === 'Escape') {
      if (imageModal?.classList.contains('open')) imageModal.classList.remove('open');
      else close();
    }
    if (e.key === 'ArrowRight') pageFlip.flipNext('bottom');
    if (e.key === 'ArrowLeft') pageFlip.flipPrev('bottom');
  };

  document.addEventListener('keydown', onKeydown);
  popup.querySelector('.event-close').addEventListener('click', close);
  popup.querySelector('.event-open').addEventListener('click', () => pageFlip.flipNext('bottom'));
  popup.querySelector('[data-turn="prev"]').addEventListener('click', () => pageFlip.flipPrev('bottom'));
  nextBtn.addEventListener('click', () => pageFlip.flipNext('bottom'));
  popup.addEventListener('click', e => { if (e.target === popup) close(); });

  void popup.offsetWidth; // ให้ transition เริ่มจากสถานะปิด
  popup.classList.add('-open');
  popup.focus({ preventScroll: true });
}

// renderPage / bindZoom มาจาก Catalog หลัก เพื่อให้หน้าสินค้าหน้าตาเหมือนกัน
export async function showEventPopup(event, helpers) {
  if (!event) return;

  const seenKey = `eventSeen:${event.id}`;
  if (!previewId && sessionStorage.getItem(seenKey)) return;

  await Promise.all([
    waitForIntro().then(() => new Promise(resolve => setTimeout(resolve, SHOW_DELAY))),
    preload(event.items[0].image),
    preload('/images/cover-relief.webp'),
    document.fonts?.ready,
  ]);

  if (!previewId) sessionStorage.setItem(seenKey, '1');
  openPopup(event, helpers);
}
