// flip-motion.js
// ปรับจังหวะการพลิกหน้าของ PageFlip 2.0.7 ให้มีน้ำหนักเหมือนกระดาษจริง
//
// ตัวไลบรารีพลิกด้วยความเร็วคงที่เป็นเส้นตรงและไม่มี option ให้เปลี่ยน easing
// จึงต้องแทนที่ method ภายในของ instance (ถ้าอัปเดตเวอร์ชัน PageFlip ต้องเช็กไฟล์นี้ใหม่)

const FRAME_COUNT = 240;
const DRAG_DEAD_ZONE = 5;       // px ที่นิ้วต้องขยับในแนวนอนก่อนนับว่าลาก
const DRAG_FOLLOW_MS = 45;      // กระดาษไล่ตามนิ้วให้ทันในเวลาประมาณนี้ จึงไม่กระโดดไปหานิ้ว
const DRAG_TURN_AT = 0.15;      // ลากเกินสัดส่วนนี้ของหน้าแล้วปล่อย = เปิดหน้า
const DRAG_PULL_BACK = 0.1;     // แต่ถ้าลากสวนกลับมาเกินนี้ก่อนปล่อย = เปลี่ยนใจ

const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut   = t => 1 - (1 - t) ** 3;
const clamp     = (value, min, max) => Math.min(max, Math.max(min, value));

export function applyFlipMotion(pageFlip, { duration, quickDuration, peekDuration, lift, onTurn }) {
  const flipper = pageFlip.getFlipController?.();
  const render  = pageFlip.getRender?.();
  // โครงสร้างภายในไม่ตรงที่คาด -> ปล่อยให้ใช้ animation เดิมของไลบรารี
  if (!flipper?.animateFlippingTo || !flipper.showCorner || !flipper.fold || !flipper.stopMove
    || !render?.startAnimation) return;

  let interrupted = false;
  let drag = null;

  const arcHeight = cornerY => {
    const { height } = render.getRect();
    return height * lift * (cornerY > height / 2 ? -1 : 1);
  };

  // เว้นมุมกระดาษจากขอบ 1px เสมอ ตรงขอบพอดีไลบรารีจะข้ามการวาด (หน้าอื่นโผล่แว่บหนึ่งเฟรม)
  // และถ้าห่างขอบแค่เศษเสี้ยวพิกเซลจะเกิด error จนสมุดค้าง
  const drawFold = (x, y) => {
    const { pageWidth, height } = render.getRect();
    flipper.do({ x: clamp(x, 1 - pageWidth, pageWidth - 1), y: clamp(y, 1, height - 1) });
  };

  const animate = (from, to, { isFullFlip, turnsPage, resetsState }) => {
    const { pageWidth } = render.getRect();
    const ease = isFullFlip ? easeInOut : easeOut;
    // ยกมุมกระดาษขึ้นกลางทาง เฉพาะตอนพลิกเต็มหน้า
    const arc = isFullFlip ? arcHeight(to.y) : 0;

    const frames = Array.from({ length: FRAME_COUNT }, (_, i) => () => {
      const p = ease(i / (FRAME_COUNT - 1));
      drawFold(
        from.x + (to.x - from.x) * p,
        from.y + (to.y - from.y) * p + arc * Math.sin(Math.PI * p),
      );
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

  // จับมุมกระดาษเตรียมพลิก ถ้าย้อนกลับ จะเปิดหน้าก่อนหน้าไว้ข้างใต้ก่อน
  // คืนค่า y ของมุมกระดาษที่จับ หรือ null ถ้าไม่มีหน้าให้เปิดต่อ
  const startTurn = (isBack, pointY) => {
    if (isBack) {
      if (pageFlip.getCurrentPageIndex() < 1) return null;
      pageFlip.turnToPrevPage();
    }
    const { left, pageWidth, height } = render.getRect();
    if (!flipper.start({ x: left + 2 * pageWidth - 10, y: pointY })) return null;
    return flipper.calc.getCorner() === 'bottom' ? height : 0;
  };

  // ย้อนกลับในโหมดหน้าเดียว: ของเดิมหน้ากระดาษลอยเข้ามาจากนอกเล่ม
  // จึงเปิดหน้าก่อนหน้าไว้ก่อน แล้วเล่นการพลิกไปข้างหน้าแบบย้อนทาง
  const flipBack = point => {
    if (flipper.calc) render.finishAnimation();
    const { pageWidth } = render.getRect();
    const y = startTurn(true, point.y);
    if (y === null) return;

    flipper.setState('flipping');
    animate({ x: -pageWidth, y }, { x: pageWidth, y }, {
      isFullFlip: true,
      turnsPage: false,
      resetsState: true,
    });
  };

  const flip = flipper.flip.bind(flipper);
  flipper.flip = point => {
    if (drag) return releaseDrag();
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

  // ลากหน้ากระดาษด้วยนิ้วหรือเมาส์ในโหมดหน้าเดียว
  // ของเดิมเลือกทิศจากตำแหน่งที่นิ้วแตะ ไม่ใช่ทิศที่ลาก ปัดย้อนจากกลางหน้าจึงกลายเป็น
  // ม้วนหน้าถัดไปครึ่งหนึ่งแล้วดีดกลับ ส่วนตรงนี้ดูจากทิศที่ลากจริง
  // และใช้การพลิกแบบเดียวกับปุ่มลูกศรทั้งไปและกลับ
  const followDrag = now => {
    if (!drag) return;
    const { pageWidth } = render.getRect();
    const target = drag.isBack
      ? -pageWidth + 2 * pageWidth * drag.progress
      :  pageWidth - 2 * pageWidth * drag.progress;
    const elapsed = Math.max(0, now - drag.time);
    drag.time = now;
    drag.x += (target - drag.x) * (1 - Math.exp(-elapsed / DRAG_FOLLOW_MS));
    drag.y = drag.cornerY + arcHeight(drag.cornerY) * Math.sin(Math.PI * (pageWidth - drag.x) / (2 * pageWidth));
    drawFold(drag.x, drag.y);
    requestAnimationFrame(followDrag);
  };

  const fold = flipper.fold.bind(flipper);
  flipper.fold = point => {
    if (render.getOrientation() !== 'portrait') return fold(point);

    const { pageWidth } = render.getRect();
    const distance = point.x - pageFlip.mousePosition.x; // mousePosition = จุดที่เริ่มแตะ

    if (!drag) {
      if (Math.abs(distance) < DRAG_DEAD_ZONE) return;
      const isBack = distance > 0;
      if (flipper.calc) render.finishAnimation();
      // เมาส์แง้มมุมกระดาษค้างอยู่: ลากต่อจากตรงนั้นได้เลย
      const peekX = !isBack && flipper.calc ? flipper.calc.getPosition().x : pageWidth;
      const cornerY = startTurn(isBack, pageFlip.mousePosition.y);
      if (cornerY === null) return;

      onTurn?.(null);
      flipper.setState('user_fold');
      drag = {
        isBack, cornerY, progress: 0, furthest: 0,
        x: isBack ? -pageWidth : peekX, y: cornerY, time: performance.now(),
      };
      followDrag(drag.time);
    }

    const progress = (drag.isBack ? distance : -distance) / pageWidth;
    drag.progress = clamp(progress, 0, 1);
    drag.furthest = Math.max(drag.furthest, drag.progress);
  };

  const releaseDrag = () => {
    const { isBack, cornerY, progress, furthest, x, y } = drag;
    drag = null;
    const isTurned = progress > DRAG_TURN_AT && furthest - progress < DRAG_PULL_BACK;
    // ปลายทางซ้าย = หน้าที่จับอยู่ถูกพลิกออกไป (ไปหน้าถัดไป หรือยกเลิกการย้อน)
    const endsLeft = isBack !== isTurned;
    const { pageWidth } = render.getRect();
    flipper.setState('flipping');
    animate({ x, y }, { x: endsLeft ? -pageWidth : pageWidth, y: cornerY }, {
      isFullFlip: false,
      turnsPage: endsLeft,
      resetsState: true,
    });
  };

  const stopMove = flipper.stopMove.bind(flipper);
  flipper.stopMove = () => (drag ? releaseDrag() : stopMove());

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

  // ตอนพลิก ไลบรารีคัดลอกหน้ากระดาษขึ้นมาใหม่ ให้รูปในสำเนาขึ้นพร้อมหน้า ไม่แว่บเป็นช่องว่าง
  container.querySelectorAll('.page img').forEach(img => { img.decoding = 'sync'; });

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

  // ระบบขัดจังหวะนิ้ว (เช่น สายเข้า) ไลบรารีไม่ได้ฟังเหตุการณ์นี้ หน้าจึงค้างครึ่งทาง
  container.addEventListener('touchcancel', () => pageFlip.userStop(pageFlip.mousePosition));

  pageFlip.on('changeState', (e) => {
    container.classList.toggle('is-flipping', e.data === 'flipping');
  });

  return pageFlip;
}
