// js/size-viewer.js — หุ่นเทียบขนาดช่อ ลากหมุนได้รอบตัว
// แต่ละไซส์คือภาพเดียวที่เรียง 36 มุมไว้เป็นตาราง 6x6 โหลดเฉพาะไซส์ที่ลูกค้าเลือก

const FRAMES = 36;
const COLUMNS = 6;
const TURN_MS = 5200;        // หมุนโชว์หนึ่งรอบตอนเลื่อนมาเจอครั้งแรก
const DRAG_TURN = 0.75;      // ลากเต็มความกว้างภาพ = หมุนกี่รอบ
const FRICTION = 0.04;       // แรงเหวี่ยงที่เหลือหลังปล่อยมือ 1 วินาที

const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export function initSizeViewer(root) {
  const stage = root.querySelector('.size-stage');
  const canvas = root.querySelector('canvas');
  const context = canvas.getContext('2d');
  const buttons = [...root.querySelectorAll('.size-picker button')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let size = buttons.find(button => button.getAttribute('aria-pressed') === 'true').dataset.size;
  let sheet = null;          // ภาพของไซส์ที่กำลังแสดง เก็บไว้ทีละไซส์เพื่อประหยัดแรมมือถือ
  let request = 0;
  let angle = 0;             // หน่วยเป็นเฟรม
  let speed = 0;             // เฟรมต่อวินาที
  let drag = null;
  let turnStart = null;
  let hasTurned = false;
  let inView = false;
  let ticking = false;
  let lastTime = 0;

  function draw() {
    if (!sheet) return;
    const frame = ((Math.round(angle) % FRAMES) + FRAMES) % FRAMES;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.drawImage(sheet, width * (frame % COLUMNS), height * Math.floor(frame / COLUMNS), width, height, 0, 0, width, height);
    stage.setAttribute('aria-valuenow', frame * (360 / FRAMES));
  }

  function tick(time) {
    const elapsed = Math.min(time - lastTime, 60) / 1000;
    lastTime = time;

    if (turnStart !== null) {
      const progress = Math.min((time - turnStart) / TURN_MS, 1);
      angle = FRAMES * easeInOut(Math.max(progress, 0));
      if (progress === 1) turnStart = null;
    } else if (!drag) {
      angle += speed * elapsed;
      speed *= FRICTION ** elapsed;
      if (Math.abs(speed) < 0.5) speed = 0;
    }
    draw();

    // หยุดวาดเมื่อหุ่นนิ่ง ไม่กินแบตระหว่างลูกค้าอ่านส่วนอื่น
    ticking = Boolean(drag || speed || turnStart !== null);
    if (ticking) requestAnimationFrame(tick);
  }

  function wake() {
    if (ticking) return;
    ticking = true;
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }

  async function show(nextSize) {
    const current = ++request;
    size = nextSize;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.size === size)));
    root.classList.remove('-error');
    root.classList.add('-loading');

    const image = new Image();
    image.src = `/images/size-viewer/${size}.webp`;
    try {
      await image.decode();
    } catch {
      if (current === request) {
        root.classList.remove('-loading');
        root.classList.add('-error');
      }
      return;
    }
    if (current !== request) return; // ลูกค้ากดไซส์อื่นไปแล้วระหว่างโหลด

    sheet = image;
    root.classList.remove('-loading');
    root.classList.add('-ready');
    draw();
    startFirstTurn();
  }

  function startFirstTurn() {
    if (hasTurned || reducedMotion.matches || !sheet || !inView) return;
    hasTurned = true;
    turnStart = performance.now() + 350;
    wake();
  }

  function stopFirstTurn() {
    hasTurned = true;
    turnStart = null;
  }

  buttons.forEach(button => button.addEventListener('click', () => show(button.dataset.size)));

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    stopFirstTurn();
    speed = 0;
    drag = { x: event.clientX, time: event.timeStamp, from: angle };
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('-dragging');
    wake();
  });

  stage.addEventListener('pointermove', event => {
    if (!drag) return;
    const moved = (event.clientX - drag.x) / stage.clientWidth * FRAMES * DRAG_TURN;
    const seconds = Math.max(event.timeStamp - drag.time, 8) / 1000;
    angle += moved;
    speed = speed * 0.6 + (moved / seconds) * 0.4;
    drag = { x: event.clientX, time: event.timeStamp, from: drag.from };
    if (Math.abs(angle - drag.from) > 1) root.classList.add('-turned'); // รู้แล้วว่าหมุนได้ ซ่อนลูกศร
  });

  const release = event => {
    if (!drag) return;
    if (event.type === 'pointercancel' || reducedMotion.matches || event.timeStamp - drag.time > 80) speed = 0; // หยุดนิ้วค้างก่อนปล่อย = ไม่เหวี่ยง
    drag = null;
    stage.classList.remove('-dragging');
    wake();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  stage.addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    stopFirstTurn();
    speed = 0;
    angle = Math.round(angle) + step;
    root.classList.add('-turned');
    draw();
  });

  // เริ่มโหลดก่อนเลื่อนถึงเล็กน้อย และหมุนโชว์เมื่อเห็นหุ่นเกินครึ่งตัว
  const loader = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    loader.disconnect();
    if (!request) show(size);
  }, { rootMargin: '400px 0px' });
  const viewer = new IntersectionObserver(entries => {
    inView = entries[entries.length - 1].isIntersecting;
    startFirstTurn();
  }, { threshold: 0.55 });
  loader.observe(stage);
  viewer.observe(stage);
}

const root = document.getElementById('size-viewer');
if (root) initSizeViewer(root);
