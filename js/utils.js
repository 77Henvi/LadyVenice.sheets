// 🔧 บั๊ก: toISOString() คืนค่าเป็น UTC ไม่ใช่เวลาไทย (UTC+7)
// ทำให้ช่วงเที่ยงคืน-ตี 7 เวลาไทย วันที่จะเพี้ยนไปเป็น "เมื่อวาน" ทุกครั้ง
// แก้โดยดึง year/month/date จาก local time โดยตรงแทน
export function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function thisMonthStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

// รอบ To-do List เริ่มวันที่ 2 ของทุกเดือน ถึงวันที่ 1 ของเดือนถัดไป
// เช่น วันนี้ 2026-08-15 -> รอบเริ่ม 2026-08-02
//      วันนี้ 2026-08-01 -> รอบเริ่ม 2026-07-02 (ยังนับเป็นรอบเดือนก่อนหน้า)
export function currentCycleStart() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed
  const d = now.getDate();

  let cycleYear = y;
  let cycleMonth = m; // 0-indexed month ของจุดเริ่มรอบ

  if (d < 2) {
    // ยังอยู่ในรอบของเดือนก่อนหน้า
    cycleMonth = m - 1;
    if (cycleMonth < 0) {
      cycleMonth = 11;
      cycleYear = y - 1;
    }
  }

  const mm = String(cycleMonth + 1).padStart(2, '0');
  return `${cycleYear}-${mm}-02`;
}

// วันสุดท้ายของรอบปัจจุบัน (วันก่อนวันที่ 2 ของรอบถัดไป)
export function currentCycleEnd() {
  const start = currentCycleStart();
  const [y, m] = start.split('-').map(Number);
  // วันที่ 1 ของเดือนถัดจากเดือนที่รอบเริ่ม = วันสุดท้ายของรอบนี้
  let nextMonth = m + 1;
  let nextYear = y;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear = y + 1;
  }
  const mm = String(nextMonth).padStart(2, '0');
  return `${nextYear}-${mm}-01`;
}

export function fmtDate(d) {
  if (!d) return '';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}

export function fmtMoney(n) {
  return '฿' + Number(n || 0).toLocaleString('th-TH');
}

// Supabase ไม่ throw เมื่อคำสั่งล้มเหลว แต่คืน error มาใน response
// คืนค่า true ถ้าล้มเหลว เพื่อให้ผู้เรียกหยุดทำงานต่อ
export function reportError(error, msg) {
  if (!error) return false;
  console.error(msg, error);
  alert(`${msg} กรุณาลองใหม่`);
  return true;
}

export function emptyState(msg) {
  return `<div class="empty-state">
    <svg class="empty-icon" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 11l3 3L22 4"></path>
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
    </svg>
    <div class="empty-text">${msg}</div>
  </div>`;
}