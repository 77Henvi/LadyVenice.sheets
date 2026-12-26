// event-admin.js — จัดการ Event พิเศษ (อยู่ในหน้า Catalog ของ admin)
import { supabase } from "./supabase-config.js";
import { fmtDate, emptyState, reportError } from "./utils.js";
import { FLOWER_LIST, SIZE_LIST } from "./catalog-admin.js";
import {
  DEFAULT_COVER_COLOR, applyCoverTheme, bangkokToday, escapeHtml, isInPeriod, pickLiveEvent
} from "./event-common.js";

const COVER_COLORS = [
  { color: '#631016', label: 'แดงเบอร์กันดี' },
  { color: '#a8152f', label: 'แดงวาเลนไทน์' },
  { color: '#f0c3cd', label: 'ชมพูอ่อน' },
  { color: '#4a1942', label: 'ม่วงพลัม' },
  { color: '#14213d', label: 'กรมท่า' },
  { color: '#143d2b', label: 'เขียวคริสต์มาส' },
  { color: '#e9dcc3', label: 'แชมเปญ' },
  { color: '#1c1a1a', label: 'ดำ' },
];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const $ = id => document.getElementById(id);

let events = [];
let draftItems = [];       // ช่อใน Event ที่กำลังแก้ไข ยังไม่บันทึกจนกว่าจะกดบันทึก Event
let editingItem = null;    // index ของช่อที่กำลังแก้ หรือ null = เพิ่มใหม่
let pickedImage = null;    // { file, url } รูปที่เพิ่งเลือกในหน้าต่างช่อ

// ==========================================
// รายการ Event
// ==========================================
async function loadEvents() {
  const { data, error } = await supabase.from('events').select('*').order('created_at', { ascending: false });
  if (error) {
    console.error('โหลด Event ไม่สำเร็จ', error);
    const missingTable = ['PGRST205', '42P01'].includes(error.code);
    $('event-list').innerHTML = emptyState(missingTable
      ? 'ยังไม่ได้สร้างตาราง events ใน Supabase<br>ให้รันไฟล์ supabase/events.sql ก่อน'
      : 'โหลด Event ไม่สำเร็จ กรุณารีเฟรชหน้า');
    return;
  }
  events = data || [];
  renderEvents();
}

function eventStatus(event, live, today) {
  if (!event.enabled)                              return ['badge-off', 'ปิดอยู่'];
  if (event === live)                              return ['badge-ok',  'กำลังแสดง'];
  if (event.ends_on && event.ends_on < today)      return ['badge-out', 'หมดเวลาแล้ว'];
  if (!isInPeriod(event, today))                   return ['badge-low', 'รอถึงวัน'];
  if (!event.items?.length)                        return ['badge-out', 'ยังไม่มีช่อ'];
  return ['badge-low', 'มี Event อื่นแสดงอยู่'];
}

function periodText({ starts_on, ends_on }) {
  if (starts_on && ends_on) return `${fmtDate(starts_on)} – ${fmtDate(ends_on)}`;
  if (starts_on) return `ตั้งแต่ ${fmtDate(starts_on)}`;
  if (ends_on)   return `ถึง ${fmtDate(ends_on)}`;
  return 'ไม่จำกัดวัน';
}

function renderEvents() {
  const today = bangkokToday();
  const live = pickLiveEvent(events, today);

  $('event-list').innerHTML = events.length ? events.map(e => {
    const [badgeClass, badgeText] = eventStatus(e, live, today);
    return `
    <div class="item-card event-card" data-id="${e.id}">
      <div class="event-card-main">
        <div class="event-swatch" style="background:${escapeHtml(e.cover_color)}"></div>
        <div class="event-card-text">
          <div class="item-name">${escapeHtml(e.name)}</div>
          <div class="item-sub">${e.items?.length || 0} ช่อ · ${periodText(e)}</div>
          <span class="item-badge ${badgeClass}">${badgeText}</span>
        </div>
        <label class="switch" title="เปิด/ปิด Event">
          <input type="checkbox" data-action="toggle" ${e.enabled ? 'checked' : ''} aria-label="เปิดใช้งาน ${escapeHtml(e.name)}">
          <span></span>
        </label>
      </div>
      <div class="event-card-actions">
        <a class="chip" href="catalog.html?preview_event=${e.id}" target="_blank" rel="noopener">ดูตัวอย่าง</a>
        <button type="button" class="chip" data-action="edit">แก้ไข</button>
        <button type="button" class="chip" data-action="delete">ลบ</button>
      </div>
    </div>`;
  }).join('') : emptyState('ยังไม่มี Event');
}

async function toggleEvent(event, enabled) {
  if (enabled && !event.items?.length) {
    alert('Event นี้ยังไม่มีช่อดอกไม้ กรุณาเพิ่มอย่างน้อย 1 ช่อก่อนเปิด');
    renderEvents();
    return;
  }
  const { error } = await supabase.from('events').update({ enabled }).eq('id', event.id);
  reportError(error, 'เปลี่ยนสถานะ Event ไม่สำเร็จ');
  loadEvents();
}

async function deleteEvent(event) {
  if (!confirm(`ลบ Event "${event.name}" และช่อทั้งหมดในนั้น?`)) return;
  const { error } = await supabase.from('events').delete().eq('id', event.id);
  if (reportError(error, 'ลบไม่สำเร็จ')) return;
  loadEvents();
}

// ==========================================
// หน้าต่างแก้ไข Event
// ==========================================
function openEventEditor(event = null) {
  $('event-edit-id').value        = event?.id || '';
  $('event-modal-title').textContent = event ? 'แก้ไข Event' : 'สร้าง Event';
  $('event-name').value           = event?.name || '';
  $('event-cover-title').value    = event?.cover_title || '';
  $('event-cover-subtitle').value = event?.cover_subtitle || '';
  $('event-start').value          = event?.starts_on || '';
  $('event-end').value            = event?.ends_on || '';
  $('event-enabled').checked      = event?.enabled || false;
  draftItems = (event?.items || []).map(item => ({ ...item }));

  setCoverColor(event?.cover_color || DEFAULT_COVER_COLOR);
  renderCoverText();
  renderDraftItems();
  window.openModal('modal-event');
}

function setCoverColor(color) {
  $('event-color').value = color;
  applyCoverTheme($('event-cover-preview'), color);
  $('event-color-list').querySelectorAll('.color-dot').forEach(dot => {
    dot.setAttribute('aria-pressed', String(dot.dataset.color === color));
  });
}

function renderCoverText() {
  $('event-preview-title').textContent = $('event-cover-title').value.trim() || 'ข้อความบนปก';
  $('event-preview-subtitle').textContent = $('event-cover-subtitle').value.trim();
}

function renderDraftItems() {
  $('event-item-list').innerHTML = draftItems.length ? draftItems.map((item, i) => `
    <div class="event-item-row" data-index="${i}">
      <img src="${escapeHtml(item._preview || item.image)}" alt="">
      <div class="event-card-text">
        <div class="item-name">${escapeHtml(item.name)}</div>
        <div class="item-sub">${escapeHtml(item.price)}</div>
      </div>
      <div class="item-actions">
        <button type="button" class="btn-icon" data-action="up" aria-label="เลื่อนขึ้น" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="btn-icon" data-action="down" aria-label="เลื่อนลง" ${i === draftItems.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="btn-icon" data-action="edit" aria-label="แก้ไขช่อ">✏️</button>
        <button type="button" class="btn-icon danger" data-action="delete" aria-label="ลบช่อ">🗑</button>
      </div>
    </div>`).join('') : '<div class="event-item-empty">ยังไม่มีช่อดอกไม้ใน Event นี้</div>';
}

async function uploadImage(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const path = `event-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('catalog-images').upload(path, file);
  if (error) throw error;
  return supabase.storage.from('catalog-images').getPublicUrl(path).data.publicUrl;
}

async function saveEvent() {
  const id = $('event-edit-id').value;
  const row = {
    name:           $('event-name').value.trim(),
    cover_title:    $('event-cover-title').value.trim(),
    cover_subtitle: $('event-cover-subtitle').value.trim(),
    cover_color:    $('event-color').value,
    starts_on:      $('event-start').value || null,
    ends_on:        $('event-end').value || null,
    enabled:        $('event-enabled').checked,
  };

  if (!row.name || !row.cover_title) return alert('กรุณากรอกชื่อ Event และข้อความบนปก');
  if (row.starts_on && row.ends_on && row.starts_on > row.ends_on) return alert('วันสิ้นสุดต้องไม่มาก่อนวันเริ่ม');
  if (row.enabled && !draftItems.length) return alert('กรุณาเพิ่มอย่างน้อย 1 ช่อก่อนเปิดใช้งาน');

  const btn = $('btn-save-event');
  btn.disabled = true;
  btn.textContent = 'กำลังบันทึก...';

  try {
    // อัปโหลดเฉพาะรูปใหม่ ถ้าล้มเหลวกลางทาง กดบันทึกอีกครั้งจะไม่อัปโหลดซ้ำรูปที่สำเร็จแล้ว
    for (const item of draftItems) {
      if (!item._file) continue;
      item.image = await uploadImage(item._file);
      delete item._file;
    }
    row.items = draftItems.map(({ _file, _preview, ...item }) => item);

    const { error } = id
      ? await supabase.from('events').update(row).eq('id', id)
      : await supabase.from('events').insert([row]);
    if (error) throw error;

    window.closeModal('modal-event');
    loadEvents();
  } catch (error) {
    reportError(error, 'บันทึก Event ไม่สำเร็จ');
  } finally {
    btn.disabled = false;
    btn.textContent = 'บันทึก Event';
  }
}

// ==========================================
// หน้าต่างช่อดอกไม้ใน Event
// ==========================================
function openItemEditor(index = null) {
  const item = index === null ? {} : draftItems[index];
  editingItem = index;
  pickedImage = null;

  $('event-item-title').textContent = index === null ? 'เพิ่มช่อใน Event' : 'แก้ไขช่อใน Event';
  $('event-item-image').value   = '';
  $('event-item-name').value    = item.name || '';
  $('event-item-name-en').value = item.name_en || '';
  $('event-item-price').value   = item.price || '';
  $('event-item-desc').value    = item.desc || '';
  $('event-item-desc-en').value = item.desc_en || '';
  $('event-item-flower-search').value = '';
  showItemImage(item._preview || item.image);

  $('event-item-flowers').innerHTML = FLOWER_LIST.map(flower => `
    <label class="flower-checkbox-item">
      <input type="checkbox" value="${escapeHtml(flower)}" ${item.flowers?.includes(flower) ? 'checked' : ''}>
      <span>${escapeHtml(flower)}</span>
    </label>`).join('');
  $('event-item-sizes').innerHTML = SIZE_LIST.map(size => `
    <button type="button" class="size-chip ${item.sizes?.includes(size) ? 'selected' : ''}" data-size="${size}">${size}</button>`).join('');

  window.openModal('modal-event-item');
}

function showItemImage(src) {
  $('event-item-image-preview').src = src || '';
  $('event-item-image-preview').hidden = !src;
}

function pickItemImage(input) {
  const file = input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES) {
    input.value = '';
    return alert('กรุณาเลือกไฟล์รูปภาพขนาดไม่เกิน 5MB');
  }
  pickedImage = { file, url: URL.createObjectURL(file) };
  showItemImage(pickedImage.url);
}

function saveItem() {
  const previous = editingItem === null ? {} : draftItems[editingItem];
  const item = {
    ...previous,
    name:    $('event-item-name').value.trim(),
    name_en: $('event-item-name-en').value.trim(),
    price:   $('event-item-price').value.trim(),
    desc:    $('event-item-desc').value.trim(),
    desc_en: $('event-item-desc-en').value.trim(),
    flowers: [...$('event-item-flowers').querySelectorAll('input:checked')].map(cb => cb.value),
    sizes:   [...$('event-item-sizes').querySelectorAll('.selected')].map(chip => chip.dataset.size),
  };
  if (pickedImage) {
    item._file = pickedImage.file;
    item._preview = pickedImage.url;
  }

  if (!item.name || !item.price) return alert('กรุณากรอกชื่อช่อและราคา');
  if (!item.image && !item._file) return alert('กรุณาเลือกรูปช่อดอกไม้');

  if (editingItem === null) draftItems.push(item);
  else draftItems[editingItem] = item;
  renderDraftItems();
  window.closeModal('modal-event-item');
}

// ==========================================
// ผูกปุ่มต่างๆ
// ==========================================
$('event-color-list').innerHTML = COVER_COLORS.map(({ color, label }) => `
  <button type="button" class="color-dot" data-color="${color}" style="background:${color}" title="${label}" aria-label="${label}"></button>`).join('');

$('btn-new-event').addEventListener('click', () => openEventEditor());
$('btn-save-event').addEventListener('click', saveEvent);
$('btn-add-event-item').addEventListener('click', () => openItemEditor());
$('btn-save-event-item').addEventListener('click', saveItem);
$('event-cover-title').addEventListener('input', renderCoverText);
$('event-cover-subtitle').addEventListener('input', renderCoverText);
$('event-color').addEventListener('input', e => setCoverColor(e.target.value));
$('event-item-image').addEventListener('change', e => pickItemImage(e.target));

$('event-color-list').addEventListener('click', e => {
  const dot = e.target.closest('.color-dot');
  if (dot) setCoverColor(dot.dataset.color);
});

$('event-item-sizes').addEventListener('click', e => {
  e.target.closest('.size-chip')?.classList.toggle('selected');
});

$('event-item-flower-search').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  $('event-item-flowers').querySelectorAll('.flower-checkbox-item').forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
});

const eventFrom = target => events.find(e => e.id === target.closest('.event-card')?.dataset.id);

$('event-list').addEventListener('click', e => {
  const action = e.target.closest('button[data-action]')?.dataset.action;
  if (action === 'edit')   openEventEditor(eventFrom(e.target));
  if (action === 'delete') deleteEvent(eventFrom(e.target));
});

$('event-list').addEventListener('change', e => {
  if (e.target.dataset.action === 'toggle') toggleEvent(eventFrom(e.target), e.target.checked);
});

$('event-item-list').addEventListener('click', e => {
  const action = e.target.closest('button[data-action]')?.dataset.action;
  if (!action) return;
  const index = Number(e.target.closest('.event-item-row').dataset.index);

  if (action === 'edit') return openItemEditor(index);
  if (action === 'delete') {
    if (!confirm(`เอาช่อ "${draftItems[index].name}" ออกจาก Event?`)) return;
    draftItems.splice(index, 1);
  } else {
    const swapWith = index + (action === 'up' ? -1 : 1);
    [draftItems[index], draftItems[swapWith]] = [draftItems[swapWith], draftItems[index]];
  }
  renderDraftItems();
});

// RLS ให้เห็น Event ที่ยังไม่เปิดเฉพาะตอนล็อกอินแล้ว จึงโหลดเมื่อมี session
let loadedForUser = null;
supabase.auth.onAuthStateChange((_event, session) => {
  const userId = session?.user?.id || null;
  if (userId && userId !== loadedForUser) setTimeout(loadEvents, 0);
  loadedForUser = userId;
});
