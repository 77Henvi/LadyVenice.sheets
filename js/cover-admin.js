// cover-admin.js — เลือกสีปกของ Catalog หลัก (อยู่ในหน้า Catalog ของ admin)
import { supabase } from "./supabase-config.js";
import { reportError } from "./utils.js";
import { createCoverPicker } from "./cover-picker.js";
import { COVER_SETTING_KEY, fetchCatalogCover } from "./event-common.js";

const $ = id => document.getElementById(id);
const saveBtn = $('btn-save-cover');

const picker = createCoverPicker($('cover-picker'), $('cover-preview'), () => {
  saveBtn.disabled = false;
  $('cover-status').textContent = 'ยังไม่ได้บันทึก';
});

async function loadCover() {
  const { cover, error } = await fetchCatalogCover(supabase);
  if (error) {
    console.error('โหลดสีปกไม่สำเร็จ', error);
    $('cover-status').textContent = 'โหลดสีปกไม่สำเร็จ กรุณารีเฟรชหน้า';
    return;
  }
  picker.set(cover?.color, cover?.text_color);
}

saveBtn.addEventListener('click', async () => {
  const { color, textColor } = picker.value;
  saveBtn.disabled = true;
  $('cover-status').textContent = 'กำลังบันทึก...';

  const { error } = await supabase.from('site_settings')
    .upsert({ key: COVER_SETTING_KEY, value: { color, text_color: textColor } });

  if (reportError(error, 'บันทึกสีปกไม่สำเร็จ')) {
    saveBtn.disabled = false;
    $('cover-status').textContent = 'ยังไม่ได้บันทึก';
    return;
  }
  // ระหว่างรอ ถ้าเลือกสีใหม่ไปแล้ว ให้คงสถานะ "ยังไม่ได้บันทึก" ไว้
  if (saveBtn.disabled) $('cover-status').textContent = 'บันทึกแล้ว';
});

let loadedForUser = null;
supabase.auth.onAuthStateChange((_event, session) => {
  const userId = session?.user?.id || null;
  if (userId && userId !== loadedForUser) setTimeout(loadCover, 0);
  loadedForUser = userId;
});
