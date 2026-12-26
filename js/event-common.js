// event-common.js — กติกาและสีปกของ Event ที่ admin กับหน้าลูกค้าใช้ร่วมกัน

export const DEFAULT_COVER_COLOR = '#631016';

// วันที่ตามเวลาไทยเสมอ ไม่ขึ้นกับ timezone ของเครื่องลูกค้า
export function bangkokToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

export function isInPeriod(event, today = bangkokToday()) {
  return (!event.starts_on || event.starts_on <= today)
      && (!event.ends_on   || event.ends_on   >= today);
}

// แสดงครั้งละ 1 Event: ถ้าซ้อนกันหลายอัน เลือกอันที่เริ่มล่าสุด แล้วจึงดูอันที่สร้างล่าสุด
export function pickLiveEvent(events, today = bangkokToday()) {
  return events
    .filter(e => e.enabled && e.items?.length && isInPeriod(e, today))
    .sort((a, b) => (b.starts_on || '').localeCompare(a.starts_on || '')
                 || (b.created_at || '').localeCompare(a.created_at || ''))[0] || null;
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

// จากสีปกสีเดียว คำนวณเฉดขอบ ตัวหนังสือ และเส้นกรอบให้อ่านออกเสมอ
export function coverTheme(color) {
  const base = toRgb(/^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_COVER_COLOR);
  const cream = [253, 242, 214];
  const lum = luminance(base);
  const isDark = (luminance(cream) + 0.05) / (lum + 0.05) >= 3;

  return {
    '--cover-center': css(base),
    '--cover-edge':   css(mix(base, 0, isDark ? 0.45 : 0.14)),
    '--cover-ink':    css(isDark ? cream : mix(base, 0, 0.72)),
    '--cover-line':   isDark ? 'rgba(226, 194, 117, 0.45)' : css(mix(base, 0, 0.6), 0.4),
    '--event-veil':   css(mix(base, 0, isDark ? 0.72 : 0.82), 0.86),
    '--event-glow':   css(mix(base, 255, isDark ? 0.35 : 0.2), 0.45),
    '--event-petal':  css(mix(base, 255, isDark ? 0.45 : 0.25)),
  };
}

export function applyCoverTheme(el, color) {
  Object.entries(coverTheme(color)).forEach(([name, value]) => el.style.setProperty(name, value));
}
