// butterflies.js — ผีเสื้อหลังสมุด Catalog
// แต่ละตัวมีปีกสองข้างพับรอบลำตัวแบบ 3D บินวนรอบจุดของตัวเอง
// กระพือถี่ตอนไต่ขึ้น กางปีกร่อนตอนลดระดับ และเอียงตัวตามทิศที่บิน

// x, y = จุดศูนย์กลางเป็นสัดส่วนของพื้นที่, depth 0 = ไกล (เล็ก จาง ช้า) ถึง 1 = ใกล้
const DESKTOP_FLOCK = [
  { x: 0.12, y: 0.34, depth: 0.90 },
  { x: 0.23, y: 0.74, depth: 0.45 },
  { x: 0.08, y: 0.86, depth: 0.20 },
  { x: 0.27, y: 0.14, depth: 0.10 },
  { x: 0.88, y: 0.24, depth: 0.55 },
  { x: 0.80, y: 0.66, depth: 1.00 },
  { x: 0.92, y: 0.84, depth: 0.25 },
];

const MOBILE_FLOCK = [
  { x: 0.14, y: 0.09, depth: 0.45 },
  { x: 0.88, y: 0.12, depth: 0.15 },
  { x: 0.30, y: 0.94, depth: 0.60 },
  { x: 0.72, y: 0.95, depth: 0.25 },
];

const BUTTERFLY_HTML = `
  <span class="butterfly-shadow"></span>
  <span class="butterfly-body">
    <span class="butterfly-wing -left"></span>
    <span class="butterfly-wing -right"></span>
  </span>`;

const mix = (from, to, amount) => from + (to - from) * amount;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function createButterfly(container, { x, y, depth }, index, isMobile) {
  const el = document.createElement('div');
  el.className = 'butterfly';
  el.innerHTML = BUTTERFLY_HTML;

  const size = mix(38, 92, depth) * (isMobile ? 0.72 : 1);
  el.style.setProperty('--size', `${size.toFixed(1)}px`);
  el.style.setProperty('--alpha', mix(0.55, 1, depth).toFixed(2));
  container.append(el);

  const seed = index * 2.399; // กระจายจังหวะของแต่ละตัวไม่ให้ซ้ำกัน
  const speed = mix(0.16, 0.26, depth);
  // คลื่นหลายความถี่ที่หารกันไม่ลงตัว เส้นทางจึงโค้งต่อเนื่องและไม่วนซ้ำให้จับได้
  const pathX = t => Math.sin(t * speed + seed) * 0.62
    + Math.sin(t * speed * 2.31 + seed * 1.7) * 0.26
    + Math.sin(t * speed * 4.13 + seed * 2.9) * 0.09;
  const pathY = t => Math.cos(t * speed * 1.27 + seed * 1.3) * 0.56
    + Math.sin(t * speed * 2.83 + seed * 2.1) * 0.30
    + Math.sin(t * speed * 5.21 + seed) * 0.10;

  const shadow = el.querySelector('.butterfly-shadow');
  const body = el.querySelector('.butterfly-body');
  const [leftWing, rightWing] = el.querySelectorAll('.butterfly-wing');
  const rangeX = isMobile ? 0.16 : 0.085;
  const rangeY = isMobile ? 0.05 : 0.17;

  let flap = seed;
  let effort = 0.5;
  let bank = 0;
  let lastX = null;
  let lastY = null;

  return function update(time, dt, width, height) {
    const px = (x + pathX(time) * rangeX) * width;
    const py = (y + pathY(time) * rangeY) * height;
    const vx = lastX === null ? 0 : (px - lastX) / dt;
    const vy = lastY === null ? 0 : (py - lastY) / dt;
    lastX = px;
    lastY = py;

    const ease = 1 - Math.exp(-dt * 2.2);
    effort += (clamp(0.5 - vy / 34, 0, 1) - effort) * ease;
    bank += (clamp(vx * 0.9, -30, 30) - bank) * ease;

    flap += dt * Math.PI * 2 * mix(0.35, 2.1, effort);
    const closing = 0.5 - 0.5 * Math.cos(flap);
    const wing = 12 + closing * mix(16, 60, effort);
    const bob = Math.sin(flap) * size * 0.05 * effort;

    el.style.transform = `translate3d(${px.toFixed(2)}px, ${(py + bob).toFixed(2)}px, 0)`;
    body.style.transform = `rotateZ(${bank.toFixed(2)}deg) rotateX(24deg)`;
    leftWing.style.transform = `rotateY(${wing.toFixed(2)}deg)`;
    rightWing.style.transform = `rotateY(${(-wing).toFixed(2)}deg)`;
    shadow.style.transform = `rotateZ(${bank.toFixed(2)}deg) scale(${Math.cos(wing * Math.PI / 180).toFixed(3)}, 0.92)`;
  };
}

export function startButterflies(container) {
  if (!container || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const isMobile = window.innerWidth < 768;
  const flock = (isMobile ? MOBILE_FLOCK : DESKTOP_FLOCK)
    .map((spot, index) => createButterfly(container, spot, index, isMobile));

  let width = 0;
  let height = 0;
  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
  }).observe(container);

  let frame = 0;
  let last = 0;
  let time = 0;

  const tick = (now) => {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    time += dt;
    flock.forEach(update => update(time, dt, width, height));
    frame = requestAnimationFrame(tick);
  };

  // หยุดคำนวณเมื่อเลื่อนพ้นจอ
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (!entry.isIntersecting) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }).observe(container);
}
