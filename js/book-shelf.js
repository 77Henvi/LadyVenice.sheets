// js/book-shelf.js — สมุดในส่วน Our Collection และการสลับเล่มระหว่าง Catalog หลักกับ Event
import { createBook } from "./flip-motion.js";
import { applyCoverTheme, fitCoverText } from "./event-common.js";

const LEAVE_MS = 240;
const ENTER_MS = 520;
const SLIDE = 44; // px ที่เล่มเลื่อนออกและเข้าตอนสลับ

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function bookSize() {
  const isMobile = window.innerWidth < 768;
  // เดสก์ท็อป: เล่มสัดส่วน 4:5 ขยายตามความสูงจอ เผื่อที่ให้หัวข้อและเลขหน้า
  const height = isMobile
    ? Math.min((window.innerWidth - 40) * 1.25, window.innerHeight * 0.65)
    : Math.round(Math.min(640, Math.max(500, window.innerHeight - 290)));
  const width = isMobile ? window.innerWidth - 40 : Math.round(height * 0.8);
  return { width, height, isMobile };
}

// book = { title, items, coverHtml, color, textColor } โดย title ว่าง = Catalog หลัก
export function createShelf({ renderPage, bindZoom, onShow }) {
  const wrapper = document.querySelector('.flipbook-wrapper');
  const indicator = document.querySelector('.flipbook-page-indicator');
  const tabs = document.querySelector('.book-tabs');
  const marker = document.createElement('span');
  marker.className = 'book-tabs-marker';

  let books = [];
  let current = 0; // เล่มที่ลูกค้าเลือก
  let shown = 0;   // เล่มที่อยู่บนจอ ตามหลัง current ระหว่างกำลังสลับ
  let container = document.getElementById('catalog-container');
  let pageFlip = null;
  let isSwapping = false;

  function updatePageState(index) {
    const total = pageFlip.getPageCount();
    // หน้าแรก/หน้าสุดท้าย: จางปุ่มที่กดต่อไม่ได้
    const setEnd = (selector, isEnd) => document.querySelectorAll(selector)
      .forEach(btn => btn.setAttribute('aria-disabled', String(isEnd)));
    setEnd('#btn-prev, .flipbook-prev', index === 0);
    setEnd('#btn-next, .flipbook-next', index >= total - 1);
    if (indicator) indicator.textContent = `${index + 1} / ${total}`;
  }

  // ใส่ data-i18n ด้วย เพื่อให้ปุ่มสลับภาษาแปลข้อความนี้ต่อได้
  function setI18nText(el, key) {
    el.dataset.i18n = key;
    el.textContent = window.getI18nText?.(window.currentLang, key) || '';
  }

  function createTab(book, index) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'book-tab';
    tab.innerHTML = `
      <span class="book-tab-cover" aria-hidden="true"></span>
      <span class="book-tab-text">
        <span class="book-tab-name"></span>
        <span class="book-tab-status">
          <span class="book-tab-viewing"></span>
          <span class="book-tab-open"><span></span><svg viewBox="0 0 16 8" width="16" height="8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 4h14M12 1l3 3-3 3"/></svg></span>
        </span>
      </span>
    `;
    const cover = tab.querySelector('.book-tab-cover');
    applyCoverTheme(cover, book.color, book.textColor);
    // อักษรนำบนปกจิ๋ว เฉพาะชื่ออังกฤษ เพราะคำไทยอาจขึ้นต้นด้วยสระ
    cover.textContent = (book.title || 'LadyVenice').trim().match(/^[a-z]/i)?.[0].toUpperCase() || '';

    const name = tab.querySelector('.book-tab-name');
    if (book.title) name.textContent = book.title; // ชื่อ Event ไม่เปลี่ยนตามปุ่มสลับภาษา
    else setI18nText(name, 'shelf.main');
    setI18nText(tab.querySelector('.book-tab-viewing'), 'shelf.viewing');
    setI18nText(tab.querySelector('.book-tab-open > span'), 'shelf.open');
    tab.addEventListener('click', () => select(index));
    return tab;
  }

  function placeMarker() {
    const tab = tabs.querySelector('[aria-pressed="true"]');
    marker.style.width = `${tab.offsetWidth}px`;
    marker.style.height = `${tab.offsetHeight}px`;
    marker.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`;
  }

  function updateTabs() {
    tabs.querySelectorAll('.book-tab').forEach((tab, i) => {
      tab.setAttribute('aria-pressed', String(i === current));
    });
    placeMarker();
  }

  function mount(book) {
    applyCoverTheme(container, book.color, book.textColor);
    container.innerHTML = book.coverHtml
      + book.items.map((item, i) => renderPage({ realIndex: i, ...item })).join('');
    onShow(book.items);
    bindZoom(container);

    pageFlip = createBook(container, bookSize());
    const coverText = container.querySelector('.event-cover-text');
    if (coverText) fitCoverText(coverText, coverText.querySelector('.cover-title'));

    updatePageState(pageFlip.getCurrentPageIndex());
    pageFlip.on('flip', e => updatePageState(e.data));
  }

  function unmount() {
    // PageFlip ไม่มีคำสั่งหยุด render loop จึงต้องทำให้ว่างก่อนทำลาย และ destroy จะลบ container ทิ้งด้วย
    const next = container.cloneNode(false);
    next.removeAttribute('class');
    next.removeAttribute('style');
    container.before(next);
    pageFlip.getRender().render = () => {};
    pageFlip.destroy();
    container = next;
  }

  function slide(from, to, duration, easing) {
    const frame = ([x, opacity]) => ({
      opacity,
      transform: reducedMotion.matches ? 'none' : `translateX(${x}px)`,
    });
    return container.animate([frame(from), frame(to)], { duration, easing, fill: 'both' });
  }

  async function select(index) {
    if (index === current) return;
    current = index;
    updateTabs();
    if (isSwapping) return; // กดรัว: รอบที่กำลังทำอยู่จะไปจบที่เล่มล่าสุดเอง
    isSwapping = true;
    wrapper.style.minHeight = `${wrapper.offsetHeight}px`; // หน้าเว็บไม่กระโดดระหว่างไม่มีเล่ม

    do {
      const step = Math.sign(current - shown); // เลื่อนไปทางเดียวกับตำแหน่งปุ่ม
      await slide([0, 1], [-SLIDE * step, 0], LEAVE_MS, 'ease-in').finished;
      shown = current;
      unmount();
      mount(books[shown]);
      const enter = slide([SLIDE * step, 0], [0, 1], ENTER_MS, 'cubic-bezier(0.16, 1, 0.3, 1)');
      await enter.finished;
      enter.cancel();
    } while (shown !== current);

    wrapper.style.minHeight = '';
    isSwapping = false;
  }

  const flip = (selector, method) => document.querySelectorAll(selector)
    .forEach(btn => btn.addEventListener('click', () => pageFlip?.[method]('bottom')));
  flip('#btn-prev, #swipe-left, .flipbook-prev', 'flipPrev');
  flip('#btn-next, #swipe-right, .flipbook-next', 'flipNext');

  // 🔧 บั๊ก: resize ยิงซ้ำ (เช่น ตอนเปิด/ปิด dropdown ภาษาแล้ว viewport ขยับ) ทำให้
  // updateFromHtml ถูกเรียกซ้อนและหน้าการ์ดถูกเพิ่มสะสมทีละใบ (22 -> 23 -> ...)
  // แก้ด้วย debounce + เช็คจำนวนหน้าก่อนค่อย update จริง
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const pages = container.querySelectorAll('.page');
      if (pageFlip && pages.length === pageFlip.getPageCount()) {
        pageFlip.updateFromHtml(pages);
      }
    }, 200);
  });

  return {
    open(book) {
      books = [book];
      mount(book);
    },
    add(moreBooks) {
      if (!moreBooks.length) return; // มีเล่มเดียว ไม่ต้องมีปุ่มเลือก
      books.push(...moreBooks);
      tabs.append(...books.map(createTab));
      tabs.hidden = false;
      updateTabs();
      tabs.prepend(marker); // ใส่หลังวัดตำแหน่งแล้ว จะได้ไม่เลื่อนเข้ามาเองตอนเปิดหน้า
      new ResizeObserver(placeMarker).observe(tabs);
    },
  };
}
