// app.js
// ===== IMPORTS =====
import { supabase } from "./supabase-config.js";
import { todayStr, thisMonthStr, currentCycleStart, currentCycleEnd, fmtDate, fmtMoney, emptyState, reportError } from "./utils.js";
import "./auth.js"; 
import "./catalog-admin.js";
import "./event-admin.js";
import "./hero-admin.js";
import "./cover-admin.js";

// ===== DATA STATE =====
let data = { stock: [], finance: [], orders: [], todos: [] };
let appInited = false;

// ===== AUTH HELPERS & UI TOGGLE =====
function showApp() {
  document.getElementById('login-page').style.display = 'none';
  document.getElementById('main-app').style.display   = 'block';
}

function showLogin() {
  document.getElementById('login-page').style.display = 'flex';
  document.getElementById('main-app').style.display   = 'none';
}

// ตรวจสอบสถานะการล็อกอินด้วย Supabase
supabase.auth.getSession().then(({ data: { session } }) => {
  if (session) {
    showApp();
    if (!appInited) { appInited = true; init(); }
  } else {
    showLogin();
    appInited = false;
    lucide.createIcons();
  }
});

supabase.auth.onAuthStateChange((_event, session) => {
  if (session) {
    showApp();
    if (!appInited) { appInited = true; init(); }
  } else {
    showLogin();
    appInited = false;
    lucide.createIcons();
  }
});

// ===== DATA LOAD =====
async function loadData() {
  try {
    const [resStock, resFin, resOrders, resTodos] = await Promise.all([
      supabase.from('stock').select('*'),
      supabase.from('finance').select('*'),
      supabase.from('orders').select('*'),
      supabase.from('todos').select('*')
    ]);

    data.stock   = resStock.data || [];
    data.finance = resFin.data || [];
    data.orders  = resOrders.data || [];
    data.todos   = resTodos.data || [];
    
    renderAll();
  } catch (error) {
    console.error("Error loading data:", error);
  }
}

// ===== TAB =====
window.switchTab = function(tab) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.bottom-nav-item').forEach(b => b.classList.remove('active'));
  document.getElementById('page-' + tab).classList.add('active');
  document.getElementById('nav-' + tab).classList.add('active');

  const fab = document.getElementById('todo-fab');
  if (fab) fab.style.display = tab === 'home' ? 'flex' : 'none';

  if (tab === 'stats') renderStats();

  const tt = document.getElementById('stats-tooltip');
  if (tt) tt.style.display = 'none';
};

// ===== MODAL =====
window.openModal = function(id) {
  const el = document.getElementById(id);
  if (!el) { console.error("Modal not found:", id); return; }
  el.style.display = 'flex';
  el.offsetHeight;
  el.classList.add('open');
};

window.closeModal = function(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('open');
  el.addEventListener('transitionend', () => {
    if (!el.classList.contains('open')) el.style.display = '';
  }, { once: true });
};

// ===== STOCK PROFIT CALC =====
window.calcStockProfit = function() {
  const cost  = parseFloat(document.getElementById('stock-cost').value)  || 0;
  const price = parseFloat(document.getElementById('stock-price').value) || 0;
  const box   = document.getElementById('stock-profit-preview');
  const val   = document.getElementById('stock-profit-pct');

  if (!cost || !price) {
    val.textContent = '—';
    box.className = 'profit-preview';
    return;
  }

  const pct = ((price - cost) / cost) * 100;
  const diff = price - cost;
  const sign = diff >= 0 ? '+' : '';
  val.innerHTML = `${sign}${pct.toFixed(1)}% <span style="font-size:13px;font-weight:400;opacity:0.75;">(${sign}฿${Math.abs(diff).toLocaleString('th-TH')})</span>`;

  box.className = 'profit-preview ' + (pct >= 30 ? 'good' : pct >= 0 ? 'warn' : 'bad');
};

// ===== STOCK MODAL =====
window.openStockModal = function() {
  document.getElementById('stock-edit-id').value = '';
  document.getElementById('stock-modal-title').textContent = 'เพิ่มสต็อค';
  document.getElementById('stock-name').value  = '';
  document.getElementById('stock-type').value  = 'flower';
  document.getElementById('stock-unit').value  = '';
  document.getElementById('stock-qty').value   = '';
  document.getElementById('stock-min').value   = '';
  document.getElementById('stock-cost').value  = '';
  document.getElementById('stock-price').value = '';
  document.getElementById('stock-note').value  = '';
  document.getElementById('stock-profit-pct').textContent = '—';
  document.getElementById('stock-profit-preview').className = 'profit-preview';
  openModal('modal-stock');
};

// ===== STOCK =====
let stockFilter = 'all';

window.setStockFilter = (f, el) => {
  stockFilter = f;
  document.querySelectorAll('#page-stock .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderStock();
};

window.renderStock = renderStock; // ช่องค้นหาใน index.html เรียกผ่าน oninput

function renderStock() {
  const q = document.getElementById('stock-search')?.value.toLowerCase() || '';

  let list = data.stock.filter(s => {
    const name  = (s.name || '').toLowerCase();
    const match = name.includes(q);
    if (stockFilter === 'flower') return match && s.type === 'flower';
    if (stockFilter === 'supply') return match && s.type === 'supply';
    if (stockFilter === 'low')    return match && s.qty <= (s.min || 0);
    return match;
  });

  const el = document.getElementById('stock-list');
  if (!list.length) { el.innerHTML = emptyState('ไม่มีรายการ'); return; }

  el.innerHTML = list.map(s => {
    let badgeClass, badgeText;
    if (s.qty === 0)              { badgeClass = 'badge-out'; badgeText = 'หมด'; }
    else if (s.qty <= (s.min||0)) { badgeClass = 'badge-low'; badgeText = 'ใกล้หมด'; }
    else                          { badgeClass = 'badge-ok';  badgeText = 'มี'; }

    const typeClass = s.type === 'supply' ? 'supply' : '';

    return `
    <div class="item-card">
      <div class="item-card-left">
        <div class="item-name">
          <span class="tag-type ${typeClass}">${s.type === 'supply' ? 'อุปกรณ์' : 'ดอกไม้'}</span>
          ${s.name}
        </div>
        <div class="item-sub">${s.qty} ${s.unit || ''} ${s.cost ? '· ทุน ' + fmtMoney(s.cost) : ''}${s.price ? ' · ขาย ' + fmtMoney(s.price) : ''}${s.cost && s.price ? ' · กำไร ' + fmtMoney(s.price - s.cost) : ''}</div>
      </div>
      <div class="item-actions">
        <span class="item-badge ${badgeClass}">${badgeText}</span>
        <button class="btn-icon" onclick="editStock('${s.id}')">✏️</button>
        <button class="btn-icon danger" onclick="deleteItem('stock','${s.id}')">🗑</button>
      </div>
    </div>`;
  }).join('');
}

window.editStock = id => {
  const s = data.stock.find(x => x.id === id);
  if (!s) return;

  document.getElementById('stock-edit-id').value   = id;
  document.getElementById('stock-modal-title').textContent = 'แก้ไขสต็อค';
  document.getElementById('stock-name').value       = s.name  || '';
  document.getElementById('stock-type').value       = s.type  || 'flower';
  document.getElementById('stock-unit').value       = s.unit  || '';
  document.getElementById('stock-qty').value        = s.qty   ?? '';
  document.getElementById('stock-min').value        = s.min   ?? '';
  document.getElementById('stock-cost').value       = s.cost  ?? '';
  document.getElementById('stock-price').value      = s.price ?? '';
  document.getElementById('stock-note').value       = s.note  || '';

  openModal('modal-stock');
  calcStockProfit();
};

window.saveStock = async () => {
  const name = document.getElementById('stock-name').value.trim();
  if (!name) return alert('กรุณากรอกชื่อสินค้า');

  const obj = {
    name,
    type:  document.getElementById('stock-type').value,
    unit:  document.getElementById('stock-unit').value.trim(),
    qty:   parseFloat(document.getElementById('stock-qty').value)   || 0,
    min:   parseFloat(document.getElementById('stock-min').value)   || 0,
    cost:  parseFloat(document.getElementById('stock-cost').value)  || 0,
    price: parseFloat(document.getElementById('stock-price').value) || 0,
    note:  document.getElementById('stock-note').value.trim()
  };

  const id = document.getElementById('stock-edit-id').value;
  const { error } = id
    ? await supabase.from('stock').update(obj).eq('id', id)
    : await supabase.from('stock').insert([obj]);
  if (reportError(error, 'บันทึกไม่สำเร็จ')) return;

  closeModal('modal-stock');
  loadData();
};

// ===== FINANCE MODAL =====
window.openFinanceModal = function() {
  document.getElementById('fin-edit-id').value   = '';
  document.getElementById('fin-type').value      = 'income';
  document.getElementById('fin-name').value      = '';
  document.getElementById('fin-amount').value    = '';
  document.getElementById('fin-date').value      = todayStr();
  document.getElementById('fin-cat').value       = 'ขายสินค้า';
  document.getElementById('fin-note').value      = '';
  openModal('modal-finance');
};

// ===== FINANCE =====
let finFilter = 'all';
let selectedFinMonth = thisMonthStr();

function populateFinMonthSelect() {
  const select = document.getElementById('fin-month-select');
  if (!select) return;

  const months = new Set(data.finance.map(f => (f.date || '').slice(0, 7)).filter(Boolean));
  months.add(thisMonthStr());

  const sorted = [...months].sort((a, b) => b.localeCompare(a));
  const current = selectedFinMonth;

  select.innerHTML = sorted.map(m => {
    const [y, mo] = m.split('-');
    const label = new Date(+y, +mo - 1, 1).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
    const isNow = m === thisMonthStr() ? ' (เดือนนี้)' : '';
    return `<option value="${m}" ${m === current ? 'selected' : ''}>${label}${isNow}</option>`;
  }).join('');
}

window.onFinMonthChange = function() {
  selectedFinMonth = document.getElementById('fin-month-select').value;
  renderFinance();
};

window.setFinFilter = (f, el) => {
  finFilter = f;
  document.querySelectorAll('#page-finance .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderFinance();
};

function renderFinance() {
  populateFinMonthSelect();

  const month = selectedFinMonth;
  const isCurrentMonth = month === thisMonthStr();
  const monthFin = data.finance.filter(f => (f.date || '').startsWith(month));

  const income  = monthFin.filter(f => f.type === 'income').reduce((s,f) => s + f.amount, 0);
  const expense = monthFin.filter(f => f.type === 'expense').reduce((s,f) => s + f.amount, 0);
  const profit  = income - expense;

  const suffix = isCurrentMonth ? 'เดือนนี้' : 'เดือนนั้น';
  document.getElementById('fin-label-income').textContent  = `รายรับ${suffix}`;
  document.getElementById('fin-label-expense').textContent = `รายจ่าย${suffix}`;
  document.getElementById('fin-label-profit').textContent  = `กำไร/ขาดทุน${suffix}`;

  document.getElementById('fin-month-income').textContent  = fmtMoney(income);
  document.getElementById('fin-month-expense').textContent = fmtMoney(expense);

  const profitEl = document.getElementById('fin-profit');
  profitEl.textContent = (profit >= 0 ? '' : '-') + fmtMoney(Math.abs(profit));
  profitEl.className   = 'total-val ' + (profit >= 0 ? 'profit' : 'loss');

  let list = [...data.finance]
    .filter(f => (f.date || '').startsWith(month))
    .sort((a,b) => (b.date||'').localeCompare(a.date||''));
  if (finFilter === 'income')  list = list.filter(f => f.type === 'income');
  if (finFilter === 'expense') list = list.filter(f => f.type === 'expense');

  const el = document.getElementById('finance-list');
  if (!list.length) { el.innerHTML = emptyState('ไม่มีรายการ'); return; }

  el.innerHTML = list.map(f => `
    <div class="item-card">
      <div class="item-card-left">
        <div class="item-name">${f.name}</div>
        <div class="item-sub">${fmtDate(f.date)} ${f.cat ? '· ' + f.cat : ''}</div>
      </div>
      <div class="item-actions">
        <span class="finance-amount ${f.type === 'income' ? 'income' : 'expense'}">
          ${f.type === 'income' ? '+' : '-'}${fmtMoney(f.amount)}
        </span>
        <button class="btn-icon danger" onclick="deleteItem('finance','${f.id}')">🗑</button>
      </div>
    </div>`).join('');
}

window.saveFinance = async () => {
  const name   = document.getElementById('fin-name').value.trim();
  const amount = parseFloat(document.getElementById('fin-amount').value);
  if (!name || !amount) return alert('กรุณากรอกรายการและจำนวนเงิน');

  const { error } = await supabase.from('finance').insert([{
    type:   document.getElementById('fin-type').value,
    name,
    amount,
    date:   document.getElementById('fin-date').value || todayStr(),
    cat:    document.getElementById('fin-cat').value,
    note:   document.getElementById('fin-note').value.trim()
  }]);
  if (reportError(error, 'บันทึกไม่สำเร็จ')) return;

  closeModal('modal-finance');
  loadData();
};

// ===== ORDER MODAL =====
window.openOrderModal = function() {
  document.getElementById('order-edit-id').value    = '';
  document.getElementById('order-modal-title').textContent = 'เพิ่มออเดอร์';
  document.getElementById('order-customer').value   = '';
  document.getElementById('order-desc').value       = '';
  document.getElementById('order-price').value      = '';
  document.getElementById('order-date').value       = '';
  document.getElementById('order-contact').value    = '';
  document.getElementById('order-status').value     = 'pending';
  document.getElementById('order-note').value       = '';
  openModal('modal-order');
};

// ===== ORDERS =====
let orderFilter = 'all';
let selectedOrderMonth = 'all';

function populateOrderMonthSelect() {
  const select = document.getElementById('order-month-select');
  if (!select) return;

  const months = new Set(data.orders.map(o => (o.date || '').slice(0, 7)).filter(Boolean));
  months.add(thisMonthStr());

  const sorted = [...months].sort((a, b) => b.localeCompare(a));
  const current = selectedOrderMonth;

  const allOption = `<option value="all" ${current === 'all' ? 'selected' : ''}>📋 ออเดอร์ทั้งหมด</option>`;
  const monthOptions = sorted.map(m => {
    const [y, mo] = m.split('-');
    const label = new Date(+y, +mo - 1, 1).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
    const isNow = m === thisMonthStr() ? ' (เดือนนี้)' : '';
    return `<option value="${m}" ${m === current ? 'selected' : ''}>${label}${isNow}</option>`;
  }).join('');

  select.innerHTML = allOption + monthOptions;
}

window.onOrderMonthChange = function() {
  selectedOrderMonth = document.getElementById('order-month-select').value;
  renderOrders();
};

window.setOrderFilter = (f, el) => {
  orderFilter = f;
  document.querySelectorAll('#page-order .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderOrders();
};

const ORDER_STATUS_LABEL = {
  pending: 'รอดำเนินการ',
  ready:   'พร้อมส่ง',
  done:    'เสร็จแล้ว',
  cancel:  'ยกเลิก'
};

function renderOrders() {
  populateOrderMonthSelect();

  let list = [...data.orders].sort((a,b) => (b.date||'').localeCompare(a.date||''));

  if (selectedOrderMonth !== 'all') {
    list = list.filter(o => (o.date || '').startsWith(selectedOrderMonth));
  }
  if (orderFilter !== 'all') list = list.filter(o => o.status === orderFilter);

  const el = document.getElementById('order-list');
  if (!list.length) { el.innerHTML = emptyState('ไม่มีออเดอร์'); return; }

  el.innerHTML = list.map(o => `
    <div class="item-card">
      <div class="item-card-left">
        <div class="item-name">${o.customer} ${o.contact ? '<span class="item-sub">· ' + o.contact + '</span>' : ''}</div>
        <div class="item-sub">${o.desc || ''}</div>
        <div class="order-date">${o.date ? '📅 ' + fmtDate(o.date) : ''}</div>
      </div>
      <div class="item-actions" style="flex-direction:column;align-items:flex-end;gap:6px;">
        <span class="order-status status-${o.status}">${ORDER_STATUS_LABEL[o.status] || o.status}</span>
        <span class="order-price">${fmtMoney(o.price)}</span>
        <div style="display:flex;gap:4px;">
          <button class="btn-icon" onclick="editOrder('${o.id}')">✏️</button>
          <button class="btn-icon danger" onclick="deleteItem('orders','${o.id}')">🗑</button>
        </div>
      </div>
    </div>`).join('');
}

window.editOrder = id => {
  const o = data.orders.find(x => x.id === id);
  if (!o) return;

  document.getElementById('order-edit-id').value    = id;
  document.getElementById('order-modal-title').textContent = 'แก้ไขออเดอร์';
  document.getElementById('order-customer').value   = o.customer || '';
  document.getElementById('order-desc').value       = o.desc     || '';
  document.getElementById('order-price').value      = o.price    ?? '';
  document.getElementById('order-date').value       = o.date     || '';
  document.getElementById('order-contact').value    = o.contact  || '';
  document.getElementById('order-status').value     = o.status   || 'pending';
  document.getElementById('order-note').value       = o.note     || '';

  openModal('modal-order');
};

window.saveOrder = async () => {
  const customer = document.getElementById('order-customer').value.trim();
  if (!customer) return alert('กรุณากรอกชื่อลูกค้า');

  const obj = {
    customer,
    desc:    document.getElementById('order-desc').value.trim(),
    price:   parseFloat(document.getElementById('order-price').value) || 0,
    date:    document.getElementById('order-date').value    || todayStr(),
    contact: document.getElementById('order-contact').value.trim(),
    status:  document.getElementById('order-status').value,
    note:    document.getElementById('order-note').value.trim()
  };

  const id = document.getElementById('order-edit-id').value;
  const { error } = id
    ? await supabase.from('orders').update(obj).eq('id', id)
    : await supabase.from('orders').insert([obj]);
  if (reportError(error, 'บันทึกไม่สำเร็จ')) return;

  closeModal('modal-order');
  loadData();
};

// ===== DELETE =====
window.deleteItem = async (collectionName, id) => {
  if (!confirm('ลบรายการนี้?')) return;
  const { error } = await supabase.from(collectionName).delete().eq('id', id);
  if (reportError(error, 'ลบไม่สำเร็จ')) return;
  loadData();
};

// ===== DASHBOARD =====
function renderDashboard() {
  const today = todayStr();

  const todayFin = data.finance.filter(f => f.date === today);
  const income   = todayFin.filter(f => f.type === 'income').reduce((s,f) => s + f.amount, 0);
  const expense  = todayFin.filter(f => f.type === 'expense').reduce((s,f) => s + f.amount, 0);

  document.getElementById('dash-income').textContent  = fmtMoney(income);
  document.getElementById('dash-expense').textContent = fmtMoney(expense);
  document.getElementById('dash-pending').textContent = data.orders.filter(o => o.status === 'pending').length;

  const lowItems = data.stock.filter(s => s.qty <= (s.min || 0));
  document.getElementById('dash-lowstock').textContent = lowItems.length;

  const lowEl = document.getElementById('dash-lowstock-list');
  if (!lowItems.length) {
    lowEl.innerHTML = emptyState('สต็อคครบทุกรายการ');
  } else {
    lowEl.innerHTML = lowItems.slice(0, 5).map(s => {
      const badgeClass = s.qty === 0 ? 'badge-out' : 'badge-low';
      const badgeText  = s.qty === 0 ? 'หมด' : 'ใกล้หมด';
      return `
      <div class="item-card">
        <div class="item-card-left">
          <div class="item-name">${s.name}</div>
          <div class="item-sub">เหลือ ${s.qty} ${s.unit || ''}</div>
        </div>
        <span class="item-badge ${badgeClass}">${badgeText}</span>
      </div>`;
    }).join('');
  }

  const recentEl = document.getElementById('dash-recent-orders');
  const recent   = [...data.orders]
    .sort((a,b) => (b.date||'').localeCompare(a.date||''))
    .slice(0, 5);

  if (!recent.length) {
    recentEl.innerHTML = emptyState('ยังไม่มีออเดอร์');
  } else {
    recentEl.innerHTML = recent.map(o => `
      <div class="item-card">
        <div class="item-card-left">
          <div class="item-name">${o.customer}</div>
          <div class="item-sub">${o.desc || ''}</div>
          <div class="order-date">${o.date ? fmtDate(o.date) : ''}</div>
        </div>
        <div style="text-align:right;">
          <span class="order-status status-${o.status}">${ORDER_STATUS_LABEL[o.status] || o.status}</span>
          <div class="order-price" style="margin-top:4px;">${fmtMoney(o.price)}</div>
        </div>
      </div>`).join('');
  }
}

// ===== TODO =====
window.addTodo = async () => {
  const text = document.getElementById('todo-text').value.trim();
  if (!text) return;
  const time = document.getElementById('todo-time').value || '';
  const date = document.getElementById('todo-date').value || todayStr();

  const { error } = await supabase.from('todos').insert([{
    text,
    time,
    done: false,
    date,
    createdAt: Date.now()
  }]);
  if (reportError(error, 'เพิ่มงานไม่สำเร็จ')) return;

  document.getElementById('todo-text').value = '';
  setTimePickerValue('');
  setDatePickerValue(todayStr());
  loadData();
};

// ===== CUSTOM DATE PICKER =====
function setDatePickerValue(dateStr) {
  const hidden = document.getElementById('todo-date');
  const label = document.getElementById('todo-date-label');
  const native = document.getElementById('date-picker-native');
  const hint = document.getElementById('date-picker-hint');

  hidden.value = dateStr;
  if (native) native.value = dateStr;

  const today = todayStr();
  const tmr = addDays(today, 1);

  if (dateStr === today) {
    label.textContent = 'วันนี้';
  } else if (dateStr === tmr) {
    label.textContent = 'พรุ่งนี้';
  } else {
    label.textContent = fmtDate(dateStr);
  }

  if (hint) {
    hint.textContent = `เลือกได้ในรอบนี้: ${fmtDate(currentCycleStart())} – ${fmtDate(currentCycleEnd())}`;
  }
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  // ใช้ local time เหมือน todayStr() เพราะ toISOString() เป็น UTC ทำให้วันถอยไป 1 วันในเวลาไทย
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

window.setDatePickerToday = () => {
  setDatePickerValue(todayStr());
};

window.setDatePickerTomorrow = () => {
  const tmr = addDays(todayStr(), 1);
  const cycleEnd = currentCycleEnd();
  // ถ้าพรุ่งนี้เลยรอบปัจจุบันไปแล้ว ให้ล็อกไว้ที่วันสุดท้ายของรอบแทน
  setDatePickerValue(tmr > cycleEnd ? cycleEnd : tmr);
};

window.onDatePickerNativeChange = (val) => {
  if (!val) return;
  const min = currentCycleStart();
  const max = currentCycleEnd();
  let picked = val;
  if (picked < min) picked = min;
  if (picked > max) picked = max;
  setDatePickerValue(picked);
};

window.openDatePicker = () => {
  const native = document.getElementById('date-picker-native');
  const min = currentCycleStart();
  const max = currentCycleEnd();
  native.min = min;
  native.max = max;

  const current = document.getElementById('todo-date').value || todayStr();
  setDatePickerValue(current);
  openModal('modal-datepicker');
};

// ===== CUSTOM TIME PICKER =====
let timePickerHour = null;
let timePickerMinute = null;

function setTimePickerValue(hhmm) {
  const hidden = document.getElementById('todo-time');
  const btn = document.getElementById('todo-time-btn');
  const label = document.getElementById('todo-time-label');
  hidden.value = hhmm || '';
  if (hhmm) {
    label.textContent = hhmm;
    btn.classList.add('has-value');
  } else {
    label.textContent = 'เวลา';
    btn.classList.remove('has-value');
  }
}

function buildTimePickerColumns() {
  const hoursEl = document.getElementById('time-picker-hours');
  const minutesEl = document.getElementById('time-picker-minutes');

  hoursEl.innerHTML = Array.from({ length: 24 }, (_, h) =>
    `<div class="time-picker-item" data-hour="${h}" onclick="pickTimeHour(${h})">${String(h).padStart(2, '0')}</div>`
  ).join('');

  // ทุก 5 นาที ทำให้เลือกง่ายขึ้น กด "อื่นๆ" ไม่ต้องไล่ทีละนาที
  minutesEl.innerHTML = Array.from({ length: 12 }, (_, i) => i * 5).map(m =>
    `<div class="time-picker-item" data-minute="${m}" onclick="pickTimeMinute(${m})">${String(m).padStart(2, '0')}</div>`
  ).join('');
}

function refreshTimePickerHighlight() {
  document.querySelectorAll('#time-picker-hours .time-picker-item').forEach(el => {
    el.classList.toggle('selected', Number(el.dataset.hour) === timePickerHour);
  });
  document.querySelectorAll('#time-picker-minutes .time-picker-item').forEach(el => {
    el.classList.toggle('selected', Number(el.dataset.minute) === timePickerMinute);
  });
  const display = document.getElementById('time-picker-display');
  if (timePickerHour !== null && timePickerMinute !== null) {
    display.textContent = `${String(timePickerHour).padStart(2, '0')}:${String(timePickerMinute).padStart(2, '0')}`;
  } else {
    display.textContent = '--:--';
  }
}

function scrollTimePickerIntoView() {
  const h = document.querySelector(`#time-picker-hours .time-picker-item[data-hour="${timePickerHour}"]`);
  const m = document.querySelector(`#time-picker-minutes .time-picker-item[data-minute="${timePickerMinute}"]`);
  if (h) h.scrollIntoView({ block: 'center' });
  if (m) m.scrollIntoView({ block: 'center' });
}

window.pickTimeHour = (h) => {
  timePickerHour = h;
  refreshTimePickerHighlight();
};

window.pickTimeMinute = (m) => {
  timePickerMinute = m;
  refreshTimePickerHighlight();
};

window.setTimePickerNow = () => {
  const now = new Date();
  timePickerHour = now.getHours();
  // ปัดนาทีให้ตรงกับช่วง step 5 นาทีที่ใกล้ที่สุด
  timePickerMinute = Math.round(now.getMinutes() / 5) * 5 % 60;
  refreshTimePickerHighlight();
  scrollTimePickerIntoView();
};

window.clearTimePicker = () => {
  timePickerHour = null;
  timePickerMinute = null;
  refreshTimePickerHighlight();
};

window.confirmTimePicker = () => {
  if (timePickerHour !== null && timePickerMinute !== null) {
    setTimePickerValue(`${String(timePickerHour).padStart(2, '0')}:${String(timePickerMinute).padStart(2, '0')}`);
  } else {
    setTimePickerValue('');
  }
  closeModal('modal-timepicker');
};

window.openTimePicker = () => {
  buildTimePickerColumns();

  const current = document.getElementById('todo-time').value;
  if (current) {
    const [h, m] = current.split(':').map(Number);
    timePickerHour = h;
    // เลื่อนไปหาช่วง 5 นาทีที่ใกล้เคียงที่สุดที่มีในลิสต์
    timePickerMinute = Math.round(m / 5) * 5 % 60;
  } else {
    timePickerHour = null;
    timePickerMinute = null;
  }

  refreshTimePickerHighlight();
  openModal('modal-timepicker');
  setTimeout(scrollTimePickerIntoView, 50);
};

window.closeTimePicker = () => {
  closeModal('modal-timepicker');
};

window.toggleTodo = async (id, current) => {
  const { error } = await supabase.from('todos').update({ done: current !== true }).eq('id', id);
  if (reportError(error, 'อัปเดตงานไม่สำเร็จ')) return;
  loadData();
};

window.deleteTodo = async (id) => {
  const { error } = await supabase.from('todos').delete().eq('id', id);
  if (reportError(error, 'ลบไม่สำเร็จ')) return;
  loadData();
};

function renderTodos() {
  const cycleStart = currentCycleStart();
  const list = data.todos
    .filter(t => t.date >= cycleStart)
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || '') || a.createdAt - b.createdAt);

  const el = document.getElementById('todo-list');
  if (!el) return;

  if (!list.length) {
    el.innerHTML = emptyState('ยังไม่มีงานในรอบนี้');
    return;
  }

  el.innerHTML = list.map(t => `
    <div class="todo-item ${t.done ? 'done' : ''}">
      <div class="todo-checkbox ${t.done ? 'checked' : ''}" onclick="toggleTodo('${t.id}', ${t.done === true})"></div>
      <div class="todo-content">
        <div class="todo-text">${t.text}</div>
        ${t.date !== todayStr() ? `<div class="todo-time" style="opacity:.7;">${fmtDate(t.date)}${t.time ? ' · ' + t.time : ''}</div>` : (t.time ? `<div class="todo-time"> ${t.time}</div>` : '')}
      </div>
      <button class="btn-icon danger" onclick="deleteTodo('${t.id}')">🗑</button>
    </div>
  `).join('');
}

// ===== ARCHIVE =====
window.openArchiveModal = function() {
  renderArchive();
  openModal('modal-archive');
};

function renderArchive() {
  const cycleStart = currentCycleStart();
  const past = data.todos
    .filter(t => t.date < cycleStart)
    .sort((a, b) => b.date.localeCompare(a.date) || (a.time || '').localeCompare(b.time || ''));

  const el = document.getElementById('archive-list');
  if (!el) return;

  if (!past.length) {
    el.innerHTML = emptyState('ยังไม่มีประวัติ');
    return;
  }

  const groups = {};
  past.forEach(t => {
    if (!groups[t.date]) groups[t.date] = [];
    groups[t.date].push(t);
  });

  el.innerHTML = Object.entries(groups).map(([date, items]) => `
    <div class="archive-day-group">
      <div class="archive-day-label">${fmtDate(date)}</div>
      ${items.map(t => `
        <div class="todo-item ${t.done ? 'done' : ''}" style="margin-bottom:6px;">
          <div class="todo-checkbox ${t.done ? 'checked' : ''}"></div>
          <div class="todo-content">
            <div class="todo-text">${t.text}</div>
            ${t.time ? `<div class="todo-time">⏰ ${t.time}</div>` : ''}
          </div>
        </div>
      `).join('')}
    </div>
  `).join('');
}

// ===== RENDER ALL =====
function renderAll() {
  renderDashboard();
  renderStock();
  renderFinance();
  renderOrders();
  renderTodos();
  renderStats();
}

// ===== STATS =====
let statsChartInstance = null;

function populateStatsYearSelect() {
  const select = document.getElementById('stats-year-select');
  if (!select) return;

  const years = new Set(data.orders.map(o => (o.date || '').slice(0, 4)).filter(Boolean));
  years.add(String(new Date().getFullYear()));

  const sorted = [...years].sort((a, b) => b.localeCompare(a));
  const current = select.value || String(new Date().getFullYear());

  select.innerHTML = sorted.map(y =>
    `<option value="${y}" ${y === current ? 'selected' : ''}>${y}</option>`
  ).join('');
}

const MONTH_LABELS = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const MONTH_FULL   = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];

window.renderStats = function() {
  populateStatsYearSelect();
  const select = document.getElementById('stats-year-select');
  if (!select) return;
  const year = select.value || String(new Date().getFullYear());

  const yearOrders  = data.orders.filter(o => (o.date || '').startsWith(year));
  const yearFinance = data.finance.filter(f => (f.date || '').startsWith(year));

  const monthly = Array.from({ length: 12 }, (_, i) => {
    const mo       = String(i + 1).padStart(2, '0');
    const prefix   = `${year}-${mo}`;
    const orders   = yearOrders.filter(o => (o.date || '').startsWith(prefix));
    // 🔴 นับเฉพาะออเดอร์ที่สถานะ "เสร็จแล้ว" (finish) เท่านั้น
    const doneCount = orders.filter(o => o.status === 'done').length;
    const expenses = yearFinance.filter(f => f.type === 'expense' && (f.date || '').startsWith(prefix));
    const income   = yearFinance.filter(f => f.type === 'income'  && (f.date || '').startsWith(prefix));
    const revenue  = income.reduce((s, f) => s + (f.amount || 0), 0);
    const expense  = expenses.reduce((s, f) => s + (f.amount || 0), 0);
    return {
      label: MONTH_LABELS[i],
      full:  MONTH_FULL[i],
      count: orders.length,
      doneCount, // 🔴 จำนวนช่อที่ finish ในเดือนนี้
      revenue,
      expense,
      profit: revenue - expense,
      orders,
      expenses,
      income
    };
  });

  const totalOrders  = yearOrders.length;
  const totalRevenue = monthly.reduce((s, m) => s + m.revenue, 0);
  const totalExpense = monthly.reduce((s, m) => s + m.expense, 0);
  const activeMonths = monthly.filter(m => m.count > 0);
  const avgMonth     = activeMonths.length ? totalRevenue / activeMonths.length : 0;
  const bestMonth    = [...monthly].sort((a, b) => b.revenue - a.revenue)[0];

  document.getElementById('stats-total-orders').textContent  = totalOrders;
  document.getElementById('stats-total-revenue').textContent = fmtMoney(totalRevenue);
  document.getElementById('stats-avg-month').textContent     = fmtMoney(Math.round(avgMonth));
  document.getElementById('stats-best-month').textContent    = bestMonth.count > 0 ? bestMonth.full : '—';

  const netEl = document.getElementById('stats-net-profit');
  if (netEl) {
    const net = totalRevenue - totalExpense;
    netEl.textContent  = fmtMoney(net);
    netEl.style.color  = net >= 0 ? 'var(--sage)' : 'var(--dusty-rose-dark)';
  }
  const expEl = document.getElementById('stats-total-expense');
  if (expEl) expEl.textContent = fmtMoney(totalExpense);

  const canvas = document.getElementById('stats-chart');
  if (!canvas) return;
  if (statsChartInstance) statsChartInstance.destroy();

  const rose     = '#c9897a';
  const roseFill = 'rgba(201,137,122,0.12)';
  const sage     = '#8a9e8c';
  const sageFill = 'rgba(138,158,140,0.10)';

  statsChartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels: MONTH_LABELS,
      datasets: [
        {
          label: 'รายรับ',
          data: monthly.map(m => m.revenue),
          borderColor: rose,
          backgroundColor: roseFill,
          borderWidth: 2.5,
          pointBackgroundColor: monthly.map(m => m.count > 0 ? rose : 'rgba(201,137,122,0.3)'),
          pointBorderColor: rose,
          pointRadius: monthly.map(m => m.count > 0 ? 6 : 3),
          pointHoverRadius: 9,
          tension: 0.38,
          fill: true,
          order: 1,
        },
        {
          label: 'รายจ่าย',
          data: monthly.map(m => m.expense),
          borderColor: sage,
          backgroundColor: sageFill,
          borderWidth: 2,
          borderDash: [5, 4],
          pointBackgroundColor: monthly.map(m => m.expense > 0 ? sage : 'rgba(138,158,140,0.3)'),
          pointBorderColor: sage,
          pointRadius: monthly.map(m => m.expense > 0 ? 5 : 2),
          pointHoverRadius: 8,
          tension: 0.38,
          fill: true,
          order: 2,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            borderRadius: 3,
            useBorderRadius: true,
            font: { family: 'DM Sans', size: 11 },
            color: '#7a7a78',
            padding: 12,
          }
        },
        tooltip: { enabled: false }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { family: 'DM Sans', size: 11 }, color: '#7a7a78' }
        },
        y: {
          beginAtZero: true,
          grid: { color: 'rgba(44,44,42,0.05)', drawBorder: false },
          ticks: {
            font: { family: 'DM Sans', size: 11 },
            color: '#7a7a78',
            maxTicksLimit: 6,
            callback: v => v === 0 ? '0' : (v >= 1000 ? '฿'+(v/1000).toFixed(0)+'k' : '฿'+v)
          }
        }
      },
      onClick: (e, elements) => {
        if (!elements.length) return;
        const idx = elements[0].index;
        showStatsModal(monthly[idx]);
      },
      onHover: (e, elements) => {
        canvas.style.cursor = elements.length ? 'pointer' : 'default';
      }
    }
  });

  const listEl = document.getElementById('stats-month-list');
  const activeList = monthly.filter(m => m.count > 0 || m.expense > 0).reverse();
  if (!activeList.length) {
    listEl.innerHTML = emptyState('ยังไม่มีข้อมูลในปีนี้');
    return;
  }

  listEl.innerHTML = activeList.map(m => {
    const profitColor = m.profit >= 0 ? 'var(--sage)' : 'var(--dusty-rose-dark)';
    const profitSign  = m.profit >= 0 ? '+' : '';
    return `
    <div class="item-card stats-month-row" onclick="showStatsModal(${JSON.stringify(m).replace(/"/g,'&quot;')})" style="cursor:pointer;">
      <div class="item-card-left">
        <div class="item-name">${m.full}</div>
        <div class="item-sub">รับ ${fmtMoney(m.revenue)} · จ่าย ${fmtMoney(m.expense)} · ${m.doneCount} ช่อ</div>
      </div>
      <div style="text-align:right;display:flex;flex-direction:column;gap:2px;align-items:flex-end;">
        <span class="finance-amount income" style="font-size:13px;">${fmtMoney(m.revenue)}</span>
        <span style="font-size:11px;font-weight:500;color:${profitColor};">${profitSign}${fmtMoney(m.profit)}</span>
      </div>
    </div>`;
  }).join('');
  lucide.createIcons();
};

window.showStatsModal = function(month) {
  if (typeof month === 'string') month = JSON.parse(month);

  document.getElementById('sm-month-title').textContent = month.full;

  document.getElementById('sm-revenue').textContent = fmtMoney(month.revenue);
  document.getElementById('sm-expense').textContent = fmtMoney(month.expense);
  const profit    = month.profit;
  const profitEl  = document.getElementById('sm-profit');
  profitEl.textContent = (profit >= 0 ? '+' : '') + fmtMoney(profit);
  profitEl.style.color = profit >= 0 ? 'var(--sage)' : 'var(--dusty-rose-dark)';

  const ordersEl = document.getElementById('sm-orders-list');
  
  // เปลี่ยนหัวข้อจาก 'ออเดอร์' เป็น 'รายรับ'
  if(ordersEl && ordersEl.previousElementSibling) {
    ordersEl.previousElementSibling.innerHTML = '<i data-lucide="wallet" style="width:13px;height:13px;"></i> รายรับ';
  }

  if (!month.income || !month.income.length) {
    ordersEl.innerHTML = '<div class="sm-empty">ไม่มีรายการรายรับ</div>';
  } else {
    ordersEl.innerHTML = month.income.map(f => `
      <div class="sm-row">
        <div class="sm-row-left">
          <div class="sm-row-name">${f.name}</div>
          ${f.cat ? `<div class="sm-row-sub">${f.cat}</div>` : ''}
          ${f.date ? `<div class="sm-row-date">${fmtDate(f.date)}</div>` : ''}
        </div>
        <div class="sm-row-amount income">+${fmtMoney(f.amount)}</div>
      </div>`).join('');
  }

  const expEl = document.getElementById('sm-expense-list');
  if (!month.expenses || !month.expenses.length) {
    expEl.innerHTML = '<div class="sm-empty">ไม่มีรายจ่าย</div>';
  } else {
    expEl.innerHTML = month.expenses.map(f => `
      <div class="sm-row">
        <div class="sm-row-left">
          <div class="sm-row-name">${f.name}</div>
          ${f.cat ? `<div class="sm-row-sub">${f.cat}</div>` : ''}
        </div>
        <div class="sm-row-amount expense">-${fmtMoney(f.amount)}</div>
      </div>`).join('');
  }

  openModal('modal-stats-detail');
};

window.closeStatsTooltip = function() {
  document.getElementById('stats-tooltip').style.display = 'none';
};

// ===== INIT =====
function init() {
  const now = new Date();
  document.getElementById('headerDate').textContent =
    now.toLocaleDateString('th-TH', {
      weekday: 'long',
      day:     'numeric',
      month:   'long',
      year:    'numeric'
    });

  const finDate = document.getElementById('fin-date');
  if (finDate) finDate.value = todayStr();

  const todoDate = document.getElementById('todo-date');
  if (todoDate) todoDate.value = todayStr();

  const fab = document.getElementById('todo-fab');
  if (fab) fab.style.display = 'flex';

  loadData();
  lucide.createIcons();
}