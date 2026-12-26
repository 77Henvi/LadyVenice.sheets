// petal-transition.js — ปิดฉาก intro ด้วยกลีบกุหลาบพัดจากมุมขวาล่างขึ้นซ้ายบน
// ทุกกลีบวาดบน canvas เดียวจากภาพ /images/petals.webp แผ่นเดียว เครื่องลูกค้าไม่ต้องสร้างภาพเอง
// หน้า intro ถูกเปิดออกด้วย mask ที่เลื่อนไปพร้อมแนวกลีบ จบแล้วลบทุกอย่างทิ้ง
//
// ระบบพิกัด: u = ตำแหน่งตามแนวลม (1 = มุมขวาล่าง, 0 = มุมซ้ายบน), w = ระยะเยื้องข้างแนวลม
//   x = (u + w) * กว้าง, y = (u - w) * สูง

const DURATION = 3000;
const REVEAL_AT = 0.46;      // จังหวะที่ให้หน้าเว็บเริ่มแสดงตัวใต้กลีบ
const START = 0.08;          // เริ่มตอนกลีบแรกกำลังจะเข้าจอ ไม่มีช่วงรอเปล่า
const END = 1.12;            // เลยจุดจบของแนวเปิดเล็กน้อย ให้กลีบท้ายๆ ออกจากจอจนหมด
const MAX_PIXEL_RATIO = 2;

// ผังของ petals.webp: แต่ละคอลัมน์คือหนึ่งสี (ด้านหน้าคู่กับด้านหลัง)
// จากบนลงล่าง: กลีบใหญ่ 3 ทรง, กลีบเล็ก 3 ทรง, กลีบเบลอชิดกล้อง 1 ทรง
const SHEET_URL = '/images/petals.webp';
const COLOR_COUNT = 5;
const BLUSH = 4;             // คอลัมน์สุดท้ายเป็นสีชมพู ใช้แซมเล็กน้อย
const SHAPE_COUNT = 3;
const FULL = 256;
const SMALL = 96;
const SOFT = 160;
const COLUMN_WIDTH = FULL * 2;
const SMALL_TOP = FULL * SHAPE_COUNT;
const SOFT_TOP = SMALL_TOP + SMALL * SHAPE_COUNT;

const random = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const gaussian = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

function pickLook(isClose, pixels) {
  const color = Math.random() < 0.13 ? BLUSH : Math.floor(random(0, COLOR_COUNT - 1));
  const shape = Math.floor(random(0, SHAPE_COUNT));
  const x = color * COLUMN_WIDTH;
  if (isClose) return { x, y: SOFT_TOP, cell: SOFT };
  // กลีบไกลใช้ภาพที่ย่อไว้แล้ว จะได้ไม่แตกเป็นเม็ดตอนเคลื่อนที่
  if (pixels <= SMALL * 0.9) return { x, y: SMALL_TOP + shape * SMALL, cell: SMALL };
  return { x, y: shape * FULL, cell: FULL };
}

function createPetals(width, height, ratio) {
  const span = Math.sqrt(width * height);
  const scale = clamp(span / 1100, 0.62, 1.3);
  const count = Math.round(clamp(span * 0.4, 200, 500));
  const closeCount = Math.round(count * 0.016);

  const petals = Array.from({ length: count }, (_, i) => {
    const isClose = i >= count - closeCount;
    const depth = isClose ? 1 : Math.random() ** 1.5;
    const size = scale * (isClose ? random(170, 270) : 22 + depth * 76);
    return {
      look: pickLook(isClose, size * ratio),
      size,
      speed: isClose ? random(1.35, 1.7) : 1 + depth * 0.35,
      // ส่วนใหญ่เกาะแนวเปิด ที่เหลือปลิวนำหน้าและตามหลัง
      lag: Math.random() < 0.76 ? gaussian() * 0.26 : random(-0.42, 0.42),
      side: random(-0.72, 0.72),
      sway: random(0.015, 0.05),
      swayRate: random(3, 6),
      phase: random(0, Math.PI * 2),
      spin: random(-2.6, 2.6),
      tumble: random(4, 9) * (isClose ? 0.5 : 1),
      tilt: random(0, Math.PI),
    };
  });
  return petals.sort((a, b) => a.size - b.size);
}

// คืนจำนวนกลีบที่ยังอยู่ในจอ
function drawPetals(ctx, sheet, petals, progress, width, height, ratio) {
  let visible = 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width * ratio, height * ratio);

  for (const petal of petals) {
    const u = 0.5 - (progress - 0.5) * 2 * petal.speed + petal.lag;
    const w = petal.side
      + Math.sin(petal.phase + progress * petal.swayRate) * petal.sway
      + Math.sin(progress * Math.PI) * 0.07; // ลมโค้งเล็กน้อย ไม่เป็นเส้นตรง
    const x = (u + w) * width;
    const y = (u - w) * height;
    const reach = petal.size * 0.75;
    if (x < -reach || y < -reach || x > width + reach || y > height + reach) continue;

    // R(angle) · S(flip, 1) · R(tilt): พลิกรอบแกนเฉียง ให้เห็นเป็นกลีบหมุนในอากาศ
    const angle = petal.phase + progress * petal.spin;
    const turn = Math.cos(petal.phase * 2 + progress * petal.tumble);
    const flip = (turn < 0 ? -1 : 1) * Math.max(0.14, Math.abs(turn));
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const ct = Math.cos(petal.tilt), st = Math.sin(petal.tilt);
    const { x: sheetX, y: sheetY, cell } = petal.look;
    const k = petal.size * ratio / cell;
    ctx.setTransform(
      k * (ca * flip * ct - sa * st), k * (sa * flip * ct + ca * st),
      k * (-ca * flip * st - sa * ct), k * (-sa * flip * st + ca * ct),
      x * ratio, y * ratio,
    );
    ctx.drawImage(sheet, sheetX + (turn < 0 ? cell : 0), sheetY, cell, cell, -cell / 2, -cell / 2, cell, cell);
    visible++;
  }
  return visible;
}

// ออกตัวนุ่ม ไหลสม่ำเสมอ แล้วผ่อนตอนท้าย
const wind = t => t * 0.45 + (t * t * (3 - 2 * t)) * 0.55;

// เรียกตั้งแต่ intro เริ่ม เพื่อให้ภาพพร้อมก่อนถึงเวลาเล่น
export async function preparePetalTransition() {
  const image = new Image();
  image.src = SHEET_URL;
  await image.decode();
  const sheet = await createImageBitmap(image);

  return function play(screen, onReveal) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const canvas = document.createElement('canvas');
    canvas.className = 'petal-canvas';
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    const petals = createPetals(width, height, ratio);

    document.body.append(canvas);
    screen.classList.add('-petals');

    return new Promise(resolve => {
      let elapsed = 0;
      let last = performance.now();
      let revealed = false;

      const frame = (now) => {
        // ถ้าเครื่องสะดุด ให้เล่นต่อจากเดิมแทนการกระโดดข้ามภาพ
        elapsed += Math.min(now - last, 34);
        last = now;
        const progress = START + wind(Math.min(elapsed / DURATION, 1)) * (END - START);

        const opening = `${(Math.min(progress, 1) * 100).toFixed(2)}%`;
        screen.style.webkitMaskPosition = screen.style.maskPosition = `${opening} ${opening}`;
        const visible = drawPetals(ctx, sheet, petals, progress, width, height, ratio);

        if (!revealed && progress >= REVEAL_AT) {
          revealed = true;
          onReveal();
        }
        const isDone = elapsed >= DURATION || (progress > 0.9 && visible === 0);
        if (!isDone) return requestAnimationFrame(frame);

        canvas.remove();
        canvas.width = canvas.height = 0; // คืนหน่วยความจำทันที
        sheet.close();
        resolve();
      };
      requestAnimationFrame(frame);
    });
  };
}
