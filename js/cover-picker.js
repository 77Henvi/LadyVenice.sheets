// cover-picker.js — ตัวเลือกสีปกและสีตัวหนังสือพร้อมภาพตัวอย่าง (ใช้ทั้ง Catalog หลักและ Event ใน admin)
import { DEFAULT_COVER_COLOR, applyCoverTheme, coverContrast, coverInk } from "./event-common.js";

const COVER_COLORS = [
  { color: '#631016', label: 'แดงเบอร์กันดี' },
  { color: '#a8152f', label: 'แดงวาเลนไทน์' },
  { color: '#f0c3cd', label: 'ชมพูอ่อน' },
  { color: '#4a1942', label: 'ม่วงพลัม' },
  { color: '#14213d', label: 'กรมท่า' },
  { color: '#143d2b', label: 'เขียวคริสต์มาส' },
  { color: '#e0d7ce', label: 'ครีมกระดาษ' },
  { color: '#e9dcc3', label: 'แชมเปญ' },
  { color: '#1c1a1a', label: 'ดำ' },
];
const TEXT_COLORS = [
  { color: '', label: 'อัตโนมัติ เลือกให้เข้ากับสีปก' },
  { color: '#fdf2d6', label: 'ครีม' },
  { color: '#ffffff', label: 'ขาว' },
  { color: '#d9b45f', label: 'ทอง' },
  { color: '#f0c3cd', label: 'ชมพูอ่อน' },
  { color: '#631016', label: 'แดงเบอร์กันดี' },
  { color: '#3a2a22', label: 'น้ำตาลเข้ม' },
  { color: '#1c1a1a', label: 'ดำ' },
];
const MIN_CONTRAST = 3; // เกณฑ์ WCAG สำหรับตัวหนังสือขนาดใหญ่

const colorField = (name, label, colors) => `
  <div class="form-group" data-field="${name}">
    <div class="form-label">${label}</div>
    <div class="color-row">
      <div class="color-dot-list">${colors.map(({ color, label: colorLabel }) => `
        <button type="button" class="color-dot${color ? '' : ' -auto'}" data-color="${color}" style="background:${color}" title="${colorLabel}" aria-label="${colorLabel}">${color ? '' : 'Auto'}</button>`).join('')}
      </div>
      <input type="color" class="color-custom" title="เลือกสีเอง" aria-label="${label} เลือกเอง">
    </div>
  </div>`;

export function createCoverPicker(container, preview, onChange = () => {}) {
  let value = { color: DEFAULT_COVER_COLOR, textColor: null };

  container.innerHTML = colorField('color', 'สีปก', COVER_COLORS)
    + colorField('textColor', 'สีตัวหนังสือ', TEXT_COLORS)
    + '<p class="cover-warning" role="status" hidden>สีตัวหนังสือใกล้กับสีปก ลูกค้าอาจอ่านยาก</p>';
  const warning = container.querySelector('.cover-warning');

  const render = () => {
    const shown = { color: value.color, textColor: coverInk(value.color, value.textColor) };
    container.querySelectorAll('[data-field]').forEach(field => {
      const { field: name } = field.dataset;
      field.querySelector('.color-custom').value = shown[name];
      field.querySelectorAll('.color-dot').forEach(dot => {
        dot.setAttribute('aria-pressed', String(dot.dataset.color === (value[name] || '')));
      });
    });
    warning.hidden = coverContrast(shown.color, shown.textColor) >= MIN_CONTRAST;
    applyCoverTheme(preview, value.color, value.textColor);
  };

  const pick = (target, color) => {
    value = { ...value, [target.closest('[data-field]').dataset.field]: color || null };
    render();
    onChange(value);
  };

  container.addEventListener('click', e => {
    const dot = e.target.closest('.color-dot');
    if (dot) pick(dot, dot.dataset.color);
  });
  container.addEventListener('input', e => {
    if (e.target.matches('.color-custom')) pick(e.target, e.target.value);
  });

  render();
  return {
    get value() { return value; },
    set(color, textColor) {
      value = { color: color || DEFAULT_COVER_COLOR, textColor: textColor || null };
      render();
    },
  };
}
