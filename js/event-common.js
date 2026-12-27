// event-common.js — กติกาของ Event และสีปก (Event กับ Catalog หลัก) ที่ admin กับหน้าลูกค้าใช้ร่วมกัน

export const DEFAULT_COVER_COLOR = '#631016';
export const COVER_SETTING_KEY = 'catalog_cover';

// วันที่ตามเวลาไทยเสมอ ไม่ขึ้นกับ timezone ของเครื่องลูกค้า
export function bangkokToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

export function isInPeriod(event, today = bangkokToday()) {
  return (!event.starts_on || event.starts_on <= today)
      && (!event.ends_on   || event.ends_on   >= today);
}

// เรียงอันที่เริ่มล่าสุดก่อน แล้วจึงดูอันที่สร้างล่าสุด
export function liveEvents(events, today = bangkokToday()) {
  return events
    .filter(e => e.enabled && e.items?.length && isInPeriod(e, today))
    .sort((a, b) => (b.starts_on || '').localeCompare(a.starts_on || '')
                 || (b.created_at || '').localeCompare(a.created_at || ''));
}

// ป้อปอัพแสดงครั้งละ 1 Event
export function pickLiveEvent(events, today = bangkokToday()) {
  return liveEvents(events, today)[0] || null;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

// ===== สีปก =====
const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix   = (rgb, target, amount) => rgb.map(c => Math.round(c + (target - c) * amount));
const css   = (rgb, alpha = 1) => `rgba(${rgb.join(', ')}, ${alpha})`;

function luminance(rgb) {
  const [r, g, b] = rgb.map(c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const CREAM = '#fdf2d6';
const isColor = value => /^#[0-9a-f]{6}$/i.test(value);
const toHex = rgb => '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('');

export function coverContrast(a, b) {
  const [dark, light] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const isDarkCover = color => coverContrast(CREAM, color) >= 3;

// สีตัวหนังสือที่ใช้จริง ถ้าไม่ได้เลือกไว้จะคำนวณให้อ่านออกบนสีปก
export function coverInk(color, textColor) {
  if (isColor(textColor)) return textColor;
  return isDarkCover(color) ? CREAM : toHex(mix(toRgb(color), 0, 0.72));
}

// จากสีปก คำนวณเฉดขอบ ตัวหนังสือ และความเข้มของลายนูน
export function coverTheme(coverColor, textColor) {
  const color = isColor(coverColor) ? coverColor : DEFAULT_COVER_COLOR;
  const base = toRgb(color);
  const isDark = isDarkCover(color);

  return {
    '--cover-center': css(base),
    '--cover-edge':   css(mix(base, 0, isDark ? 0.35 : 0.08)),
    '--cover-ink':    coverInk(color, textColor),
    '--cover-relief': isDark ? '1' : '0.72',   // ความเข้มของลายนูน บนสีอ่อนเงาจะชัดกว่า จึงลดลง
    '--cover-shade':  isDark ? '0.5' : '0.16', // เงาสันและขอบเล่ม
    '--event-veil':   css(mix(base, 0, isDark ? 0.72 : 0.82), 0.86),
    '--event-glow':   css(mix(base, 255, isDark ? 0.35 : 0.2), 0.45),
    '--event-petal':  css(mix(base, 255, isDark ? 0.45 : 0.25)),
  };
}

export function applyCoverTheme(el, color, textColor) {
  Object.entries(coverTheme(color, textColor)).forEach(([name, value]) => el.style.setProperty(name, value));
}

// ย่อชื่อบนปกจนข้อความทั้งหมดอยู่ในกรอบลาย ไม่ทับลวดลาย
export function fitCoverText(textBox, title) {
  const MIN_FONT_SIZE = 9;
  const maxHeight = textBox.parentElement.clientHeight * 0.5;
  title.style.fontSize = '';
  let size = parseFloat(getComputedStyle(title).fontSize);
  while (size > MIN_FONT_SIZE && (textBox.offsetHeight > maxHeight || title.scrollWidth > title.clientWidth)) {
    size -= 1;
    title.style.fontSize = `${size}px`;
  }
}

// { cover: { color, text_color } หรือ null ถ้ายังไม่เคยตั้ง, error }
export async function fetchCatalogCover(supabase) {
  const { data, error } = await supabase
    .from('site_settings').select('value').eq('key', COVER_SETTING_KEY).maybeSingle();
  return { cover: data?.value || null, error };
}
