// js/addon-tray.js — ถาด Add-on กดแล้วเปลี่ยนของบนถาด: ซอง โบว์ ราคา
// ข้อความและราคาอยู่ที่ addon.<data-name> และ addon.<data-name>.next ใน js/i18n.js

const root = document.getElementById('addon-tray');
const items = [...root.querySelectorAll('.addon-item')];
const caption = root.querySelector('.addon-caption');
const hint = root.querySelector('.addon-hint > span');
const live = root.querySelector('.addon-live');
let current = 0;

// ใส่ data-i18n ด้วย เพื่อให้ปุ่มสลับภาษาแปลข้อความนี้ต่อได้
function setText(element, key) {
  element.dataset.i18n = key;
  element.innerHTML = window.getI18nText(window.currentLang, key);
}

root.querySelector('.addon-button').addEventListener('click', () => {
  current = (current + 1) % items.length;
  items.forEach((item, i) => item.classList.toggle('-current', i === current));

  const { name } = items[current].dataset;
  setText(caption, `addon.${name}`);
  setText(hint, `addon.${name}.next`);
  setText(live, `addon.${name}`);
});
