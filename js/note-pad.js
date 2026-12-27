// js/note-pad.js — สมุดโน้ต Add-on กดแล้วฉีกทีละหน้า
// ลายเส้นดินสอวาดจากพิกัดใน SVG สามชุดที่เบี้ยวไม่เท่ากัน แล้วให้ CSS สลับชุดที่ 2 fps

const PAGE = { width: 100, height: 142 }; // หน่วยเดียวกับ --u ใน catalog.css
const DRAWINGS = 3;
const STRIPS = 8;            // แบ่งหน้ากระดาษตามแนวนอนให้โค้งงอได้
const TEAR_LINE = 9.5;       // แนวรอยฉีกใต้ห่วง
const GRAB_MS = 170;
const RIP_MS = 430;
const FALL_MS = 780;
const RETURN_MS = 620;
const SVG_NS = 'http://www.w3.org/2000/svg';

const clamp01 = t => Math.min(Math.max(t, 0), 1);
const easeOut = t => 1 - (1 - t) ** 3;
const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const jitter = amount => (Math.random() * 2 - 1) * amount;

/* ---------- ลายเส้นดินสอ ---------- */

// แต่ละตัวอักษรคือเส้นที่ลากต่อกันทีละจุด
const LETTERS = {
  A: [[[0, 24], [3, 12], [6, 0], [9, 12], [12, 24]], [[2, 15.6], [10.4, 15]]],
  D: [[[0.6, 0], [0.8, 12], [0.6, 24]], [[-0.8, 0.4], [6.5, 1], [11.6, 7], [12, 15], [7.5, 22.6], [-0.6, 24]]],
  O: [[[7.5, 0], [2, 3.6], [0, 12], [2, 20.6], [6.5, 24], [11.4, 20.4], [13, 12], [11, 3.6], [6.4, -0.2], [4.6, 1]]],
  N: [[[0, 24.4], [0.3, 12], [0.4, 0]], [[0.2, 0], [6, 12.4], [11.6, 24]], [[11.6, 24.4], [11.8, 12], [12, -0.4]]],
  $: [[[16.4, 6], [13.4, 2], [8, 0.6], [3, 3], [2, 8.6], [6, 13], [11.6, 16], [16, 20.6], [15, 27], [9.4, 30.4], [4, 29], [0.8, 24.4]], [[9.4, -4.4], [9, 15], [8.8, 35.4]]],
  '+': [[[0, 15.4], [10, 15], [19, 14.8]], [[9.6, 5.4], [9.4, 15], [9.6, 25]]],
};

const place = (letter, x, y, scale = 1) =>
  LETTERS[letter].map(line => line.map(([px, py]) => [x + px * scale, y + py * scale]));

const flower = (x, y, size) => {
  const petals = Array.from({ length: 5 }, (_, i) => {
    const at = (turn, reach) => {
      const angle = (i + turn) / 5 * Math.PI * 2 - Math.PI / 2;
      return [x + Math.cos(angle) * size * reach, y + Math.sin(angle) * size * reach];
    };
    return [at(-0.12, 0.26), at(-0.4, 0.78), at(0, 1.06), at(0.4, 0.78), at(0.12, 0.26)];
  });
  const middle = Array.from({ length: 7 }, (_, i) => [x + Math.cos(i) * size * 0.2, y + Math.sin(i) * size * 0.2]);
  return [...petals, middle];
};

const SKETCHES = {
  cover: [
    { tone: 'ink', lines: [
      ...place('A', 11, 30), ...place('D', 26, 30.6), ...place('D', 41, 29.8),
      ...place('O', 61, 30.4), ...place('N', 77.4, 29.8),
    ] },
    { tone: 'red', lines: [
      ...place('$', 27, 70, 1.12), ...place('+', 53, 70.4, 1.12),
      [[22, 115], [38, 113.4], [58, 114.6], [79, 112.8]],
      [[30, 119], [48, 117.8], [70, 118.4]],
    ] },
  ],
  price: [{ tone: 'red', lines: [[[32, 135], [45, 133.8], [57, 134.8], [68, 133.6]]] }],
  last: [{ tone: 'red', lines: [
    [[14, 73.6], [36, 72.4], [62, 73.6], [86, 72.2]],
    ...flower(50, 110, 7.5), ...flower(33, 113, 4.6), ...flower(67, 113, 4.6),
  ] }],
};

// เส้นโค้งนุ่มผ่านทุกจุด (Catmull-Rom)
function curve(points) {
  let path = `M${points[0].map(n => n.toFixed(2))}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] || points[i], points[i], points[i + 1], points[i + 2] || points[i + 1]];
    const numbers = [
      b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1],
    ];
    path += `C${numbers.map(n => n.toFixed(2)).join(' ')}`;
  }
  return path;
}

function svg(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  return element;
}

function drawSketch(sheet) {
  const canvas = svg('svg', { class: 'note-sketch', viewBox: `0 0 ${PAGE.width} ${PAGE.height}` });
  for (let i = 0; i < DRAWINGS; i++) {
    const drawing = svg('g', { class: 'note-drawing', style: `--turn: ${i}` });
    SKETCHES[sheet.dataset.sketch].forEach(({ tone, lines }) => {
      // ลากทับหลายรอบแบบคนร่างภาพ เส้นหลังๆ บางและหลุดแนวกว่า
      [[0.45, '-main'], [0.9, '-loose'], [1.15, '-loose'], [1.4, '-loose']].forEach(([wobble, weight]) => {
        const d = lines.map(line => curve(line.map(([x, y]) => [x + jitter(wobble), y + jitter(wobble)]))).join('');
        drawing.append(svg('path', { class: `-${tone} ${weight}`, d }));
      });
    });
    canvas.append(drawing);
  }
  sheet.append(canvas);
}

/* ---------- กระดาษ ---------- */

function box(className, parent) {
  const element = document.createElement('div');
  element.className = className;
  parent?.append(element);
  return element;
}

function tornEdge(depth, roughness) {
  const points = [];
  for (let x = 0; x < PAGE.width; x += 1.2 + Math.random() * 1.8) points.push([x, depth + jitter(roughness)]);
  points.push([PAGE.width, depth + jitter(roughness)]);
  return points;
}

const polygon = points => `polygon(${points.map(([x, y]) => `calc(${x.toFixed(2)} * var(--u)) calc(${y.toFixed(2)} * var(--u))`).join(',')})`;
const above = edge => polygon([[0, 0], ...edge, [PAGE.width, 0]]);
const below = edge => polygon([...edge, [PAGE.width, PAGE.height], [0, PAGE.height]]);

// สำเนาหน้ากระดาษเป็นแถบต่อกัน คืนฟังก์ชันที่ตั้งความโค้งของแผ่น
function foldable(sheet, parent) {
  const height = PAGE.height / STRIPS;
  const shades = [];
  const strips = [];
  let joint = parent;
  for (let i = 0; i < STRIPS; i++) {
    joint = box('note-strip', joint);
    joint.style.top = i ? `calc(${height} * var(--u))` : 0;
    joint.style.height = `calc(${height} * var(--u))`;
    const face = box('note-face', joint);
    const copy = sheet.cloneNode(true);
    copy.classList.add('-current');
    copy.querySelectorAll('[data-i18n]').forEach(text => text.removeAttribute('data-i18n'));
    copy.style.top = `calc(${-i * height} * var(--u))`;
    face.append(copy);
    shades.push(box('note-shade', face));
    strips.push(joint);
  }
  return {
    firstFace: strips[0].firstChild,
    bend(amount) {
      let total = 0;
      strips.forEach((strip, i) => {
        const angle = amount * (4 + i * 2.1);
        total += angle;
        strip.style.transform = `rotateX(${angle.toFixed(2)}deg)`;
        shades[i].style.opacity = (Math.abs(Math.sin(total * Math.PI / 180)) * 0.24).toFixed(3);
      });
    },
  };
}

function animate(duration, frame) {
  return new Promise(resolve => {
    const start = performance.now();
    const step = now => {
      const time = Math.min(Math.max(now - start, 0), duration);
      frame(time);
      if (time < duration) requestAnimationFrame(step);
      else resolve();
    };
    frame(0);
    requestAnimationFrame(step);
  });
}

export function initNotePad(root) {
  const front = root.querySelector('.note-front');
  const sheets = [...root.querySelectorAll('.note-sheet')];
  const rings = root.querySelector('.note-rings');
  const button = root.querySelector('.note-tear');
  const hint = root.querySelector('.note-hint');
  const live = root.querySelector('.note-live');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let page = 0;
  let returning = false;

  const isLast = () => page === sheets.length - 1;

  function setText(element, key) {
    element.dataset.i18n = key;
    element.innerHTML = window.getI18nText(window.currentLang, key);
  }

  function showPage() {
    sheets.forEach((sheet, i) => sheet.classList.toggle('-current', i === page));
    setText(hint, isLast() ? 'note.restart' : 'note.hint');
    const text = sheets[page].querySelector('[data-i18n]');
    if (text) setText(live, text.dataset.i18n);
    else {
      delete live.dataset.i18n;
      live.textContent = 'ADD ON $+';
    }
  }

  // WebKit บางรุ่นเรียงชั้นตามลำดับใน DOM ไม่ใช่ translateZ
  // ลำดับจากล่างขึ้นบน: หน้ากระดาษ เงา เศษใต้ห่วง ห่วง แผ่นที่กำลังฉีก
  const underStubs = element => front.insertBefore(element, front.querySelector('.note-stub') || rings);

  function leaveStub(edge) {
    const stub = underStubs(box('note-stub'));
    box('note-fibre', stub).style.clipPath = above(edge.map(([x, y]) => [x + jitter(0.4), y + 0.3 + Math.random() * 0.9]));
    box('note-stub-paper', stub).style.clipPath = above(edge);
  }

  async function tear() {
    const sheet = sheets[page];
    const edge = tornEdge(TEAR_LINE + jitter(0.8), 0.55);
    leaveStub(edge);
    if (reducedMotion.matches) {
      page++;
      showPage();
      return;
    }

    const flight = box('note-flight', front);
    const cast = underStubs(box('note-cast'));
    const body = box('note-body', flight);
    const paper = foldable(sheet, body);
    paper.firstFace.style.clipPath = below(edge);
    page++;
    showPage();

    await animate(GRAB_MS + RIP_MS + FALL_MS, time => {
      const grab = easeOut(clamp01(time / GRAB_MS));
      const rip = clamp01((time - GRAB_MS) / RIP_MS);
      const fall = clamp01((time - GRAB_MS - RIP_MS) / FALL_MS);
      // ขาดเป็นจังหวะตามรูห่วงห้ารู ไม่ลื่นเป็นเส้นตรง
      const notch = Math.min(Math.floor(rip * 5), 4);
      const torn = (notch + easeOut(clamp01(rip * 5 - notch))) / 5;

      const drop = fall ** 1.7;
      const x = -16 * easeInOut(fall);
      const y = torn * 3 + drop * 74;
      const z = grab * 1.5 + torn * 4 + easeOut(fall) * 34;
      const spin = -7.5 * torn - 17 * easeInOut(fall);
      const twist = 7 * torn - Math.sin(fall * 5) * 15;
      body.style.transform = `translate3d(calc(${x} * var(--u)), calc(${y} * var(--u)), calc(${z} * var(--u))) rotateZ(${spin}deg) rotateY(${twist}deg)`;
      paper.bend(0.42 * grab + 0.24 * torn - 0.5 * Math.sin(fall * Math.PI * 1.15));
      body.style.opacity = 1 - clamp01((fall - 0.6) / 0.4);
      cast.style.opacity = grab * (1 - easeOut(fall));
    });
    flight.remove();
    cast.remove();
  }

  // หน้าสุดท้ายแล้ว: วางกระดาษชุดเดิมกลับลงบนสมุด
  async function restart() {
    const finish = () => {
      page = 0;
      front.querySelectorAll('.note-stub').forEach(stub => stub.remove());
      showPage();
    };
    if (reducedMotion.matches) {
      finish();
      return;
    }
    returning = true;
    const flight = front.insertBefore(box('note-flight'), rings);
    const cast = underStubs(box('note-cast'));
    const body = box('note-body', flight);
    const paper = foldable(sheets[0], body);
    await animate(RETURN_MS, time => {
      const progress = time / RETURN_MS;
      const lift = 1 - easeInOut(progress);
      paper.bend(lift * 0.85);
      body.style.opacity = clamp01(progress * 4);
      cast.style.opacity = clamp01(progress * 4) * lift;
    });
    finish();
    flight.remove();
    cast.remove();
    returning = false;
  }

  sheets.forEach(drawSketch);
  root.classList.add('-ready');
  button.addEventListener('click', () => {
    if (returning) return;
    if (isLast()) restart();
    else tear();
  });

  // หยุดลายเส้นขยับเมื่อเลื่อนพ้นจอ
  new IntersectionObserver(entries => {
    root.classList.toggle('-inView', entries[entries.length - 1].isIntersecting);
  }).observe(root);
}

const root = document.getElementById('note-pad');
if (root) initNotePad(root);
