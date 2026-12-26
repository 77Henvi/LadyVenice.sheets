// flip-motion.js
// ปรับจังหวะการพลิกหน้าของ PageFlip 2.0.7 ให้มีน้ำหนักเหมือนกระดาษจริง
//
// ตัวไลบรารีพลิกด้วยความเร็วคงที่เป็นเส้นตรงและไม่มี option ให้เปลี่ยน easing
// จึงต้องแทนที่ method ภายในของ instance (ถ้าอัปเดตเวอร์ชัน PageFlip ต้องเช็กไฟล์นี้ใหม่)

const FRAME_COUNT = 240;

const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut   = t => 1 - (1 - t) ** 3;

export function applyFlipMotion(pageFlip, { duration, quickDuration, peekDuration, lift, onTurn }) {
  const flipper = pageFlip.getFlipController?.();
  const render  = pageFlip.getRender?.();
  // โครงสร้างภายในไม่ตรงที่คาด -> ปล่อยให้ใช้ animation เดิมของไลบรารี
  if (!flipper?.animateFlippingTo || !flipper.showCorner || !render?.startAnimation) return;

  let interrupted = false;

  const animate = (from, to, { isFullFlip, turnsPage, resetsState }) => {
    const { pageWidth, height } = render.getRect();
    const ease = isFullFlip ? easeInOut : easeOut;
    // ยกมุมกระดาษขึ้นกลางทาง เฉพาะตอนพลิกเต็มหน้า
    const arc = isFullFlip ? height * lift * (to.y > height / 2 ? -1 : 1) : 0;

    const frames = Array.from({ length: FRAME_COUNT }, (_, i) => () => {
      const p = ease(i / (FRAME_COUNT - 1));
      flipper.do({
        x: from.x + (to.x - from.x) * p,
        y: from.y + (to.y - from.y) * p + arc * Math.sin(Math.PI * p),
      });
    });

    const travelled = Math.abs(to.x - from.x) / (2 * pageWidth);
    const time = isFullFlip
      ? (interrupted ? quickDuration : duration)
      : Math.max(peekDuration, duration * travelled);

    render.startAnimation(frames, time, () => {
      if (!flipper.calc) return;
      if (turnsPage) {
        if (flipper.calc.getDirection() === 1) pageFlip.turnToPrevPage();
        else pageFlip.turnToNextPage();
      }
      if (resetsState) {
        render.setBottomPage(null);
        render.setFlippingPage(null);
        render.clearShadow();
        flipper.setState('read');
        flipper.reset();
      }
    });
  };

  flipper.animateFlippingTo = (from, to, turnsPage, resetsState = true) => animate(from, to, {
    isFullFlip: turnsPage && from.x > render.getRect().pageWidth * 0.8,
    turnsPage,
    resetsState,
  });

  // ย้อนกลับในโหมดหน้าเดียว: ของเดิมหน้ากระดาษลอยเข้ามาจากนอกเล่ม
  // จึงเปิดหน้าก่อนหน้าไว้ก่อน แล้วเล่นการพลิกไปข้างหน้าแบบย้อนทาง
  const flipBack = point => {
    if (flipper.calc) render.finishAnimation();
    if (pageFlip.getCurrentPageIndex() < 1) return;

    pageFlip.turnToPrevPage();
    const { left, pageWidth, height } = render.getRect();
    if (!flipper.start({ x: left + 2 * pageWidth - 10, y: point.y })) return;

    flipper.setState('flipping');
    const y = flipper.calc.getCorner() === 'bottom' ? height : 0;
    animate({ x: -pageWidth, y }, { x: pageWidth, y }, {
      isFullFlip: true,
      turnsPage: false,
      resetsState: true,
    });
  };

  const flip = flipper.flip.bind(flipper);
  flipper.flip = point => {
    // กดซ้ำระหว่างหน้ายังพลิกไม่จบ = อยากเปิดผ่านเร็วๆ ให้หน้าถัดไปพลิกไวขึ้น
    interrupted = flipper.getState() === 'flipping';
    const isBack = flipper.getDirectionByPoint(render.convertToBook(point)) === 1;

    if (isBack && render.getOrientation() === 'portrait') flipBack(point);
    else flip(point);

    interrupted = false;
    if (flipper.getState() === 'flipping') {
      onTurn?.(isBack ? null : flipper.bottomPage?.getElement());
    }
  };

  // มุมกระดาษแง้มตอนเอาเมาส์ชี้: ของเดิมกระตุกตามเมาส์ และแง้มแม้เมาส์อยู่นอกเล่ม
  const showCorner = flipper.showCorner.bind(flipper);
  flipper.showCorner = point => {
    const { left, pageWidth } = render.getRect();
    const insideBook = render.getOrientation() !== 'portrait' || point.x >= left + pageWidth;

    if (insideBook && flipper.isPointOnCorners(point)) {
      if (!flipper.calc) showCorner(point);
    } else if (flipper.getState() === 'fold_corner') {
      showCorner(point);
    }
  };
}

// สร้างสมุดพลิกจาก .page ที่อยู่ใน container (ใช้ทั้ง Catalog หลักและป้อปอัพ Event)
export function createBook(container, { width, height, isMobile }) {
  const pageFlip = new St.PageFlip(container, {
    width,
    height,
    useMouseEvents: true,
    swipeDistance: 15,
    clickEventForward: true,
    showCover: true,
    mobileScrollSupport: false,
    drawShadow: true,
    maxShadowOpacity: 0.22,
    showPageCorners: true,
    flippingTime: 1200
  });

  pageFlip.loadFromHTML(container.querySelectorAll('.page'));

  // ให้เนื้อหาหน้าถัดไปค่อยๆ เผยตามกระดาษที่เปิด (ย้อนกลับไม่ต้องเผยซ้ำ)
  const revealPage = (page) => {
    container.querySelectorAll('.is-revealing').forEach(el => el.classList.remove('is-revealing'));
    if (!page) return;
    void page.offsetWidth; // บังคับ reflow ให้ animation เริ่มใหม่ทุกครั้ง
    page.classList.add('is-revealing');
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  applyFlipMotion(pageFlip, {
    ...(reducedMotion
      ? { duration: 1, quickDuration: 1, peekDuration: 1, lift: 0 }
      : { duration: isMobile ? 950 : 1150, quickDuration: 480, peekDuration: 380, lift: 0.1 }),
    onTurn: revealPage
  });

  pageFlip.on('changeState', (e) => {
    container.classList.toggle('is-flipping', e.data === 'flipping');
  });

  return pageFlip;
}
