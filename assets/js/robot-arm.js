// A stylized two-arm stacking sequence. The linked hardware film is a single Panda.
(function () {
  const canvas = document.getElementById('pick-place');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const black = '#202225';
  const rim = '#73777e';
  const tau = Math.PI * 2;
  ctx.scale(2, 2);
  ctx.lineCap = ctx.lineJoin = 'round';

  function paint(fill, stroke, width = 1) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  function oval(x, y, rx, ry, fill, stroke, width) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, tau);
    paint(fill, stroke, width);
  }
  function panel(x, y, w, h, r, fill, stroke, width) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    paint(fill, stroke, width);
  }
  function path(points, fill, stroke, width) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (fill) ctx.closePath();
    paint(fill, stroke, width);
  }
  function gradient(x, y, dx, dy, ...colors) {
    const g = ctx.createLinearGradient(x, y, x + dx, y + dy);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  // Each arm uses the same local coordinates, mirrored about the stack.
  const shoulder = { x: 53, y: 151 };
  const floor = 192, blockSize = 26;
  function smooth(t) {
    const u = Math.max(0, Math.min(1, t));
    return u * u * u * (10 + u * (6 * u - 15));
  }
  function pose(t, top) {
    const step = (start, end) => smooth((t - start) / (end - start));
    const reach = step(1.61, 2.95);
    const returnHome = step(4, 5.16);
    const setDown = step(2.59, 3.32);
    const closed = step(.78, 1.1) - step(3.36, 3.68);
    const lift = top ? 70 : 54;
    const height = lift * (step(1.14, 2.04) - setDown) + (top ? blockSize * setDown : 0);
    const x = 149 + 91 * reach;
    const y = floor - blockSize / 2 - height;
    const hover = (top ? 47 : 34) * (1 - step(0, .76) + step(3.71, 4.38));
    return {
      x: x - 91 * returnHome,
      y: y - 44 - hover + (top ? blockSize * returnHome : 0),
      closed, block: { x, y, top }
    };
  }

  // Two fixed-length links with a vertical, parallel-jaw tool at the wrist.
  function elbow(wrist) {
    const dx = wrist.x - shoulder.x, dy = wrist.y - shoulder.y;
    const distance = Math.hypot(dx, dy);
    const upper = 106, lower = 115;
    const a = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const h = Math.sqrt(upper * upper - a * a);
    return { x: shoulder.x + (dx * a + dy * h) / distance,
      y: shoulder.y + (dy * a - dx * h) / distance };
  }

  function bench(dark) {
    const line = dark ? '#606974' : '#c3cbd1';
    const ground = ctx.createRadialGradient(240, 193, 0, 240, 193, 234);
    ground.addColorStop(0, dark ? '#252931' : '#eef0f2');
    ground.addColorStop(1, dark ? '#25293100' : '#eef0f200');
    oval(240, 194, 239, 24, ground);
    for (const i of [149, 240, 331]) {
      const base = i === 240;
      const half = base ? 41 : 29;
      oval(i + 2, 199, half + 6, 5, '#12161920');
      panel(i - half, 191, 2 * half, 8, 2, base ? '#31486e' : '#8f9499');
      path([i - half, 193, i - half + 7, 185, i + half - 7, 185, i + half, 193, i + half - 2, 195, i - half + 2, 195],
        base ? '#789dc3' : (dark ? '#bfc3c9' : '#e6e8ea'), base ? '#506889' : line, 1);
      if (base) path([i - 23, 197, i + 23, 197], null, '#a7c9eb', 1.4);
    }
  }

  function pedestal() {
    const body = gradient(25, 0, 56, 0, '#a0a2a8', '#fff', '#fbfbfb', '#e6e6e6', '#afb3ba');
    oval(57, 197, 49, 7, '#12161e28');
    panel(17, 185, 72, 11, 4, black);
    panel(18, 181, 70, 10, 4, body, rim);
    panel(23, 175, 60, 8, 3, black);
    panel(26, 168, 54, 8, 2, '#bfc2c7', rim);
    panel(27, 148, 52, 25, 7, body, rim);
    panel(36, 180, 34, 2.5, 1, '#75d0f4');
    for (const x of [24, 82]) oval(x, 186, 2, 1.5, rim);
  }

  function housing(from, to, r) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
    // The black rotary collars sit behind the moulded white covers.
    panel(0, -r * .71, length, r * 1.42, 10, black);
    const shell = gradient(0, -r, 0, 2 * r, '#cfd1d5', '#fff', '#fff', '#f7f7f8', '#d4d6d9', '#aaadb1');
    ctx.beginPath();
    ctx.moveTo(2, -r);
    ctx.bezierCurveTo(32, -r, length - 38, -.58 * r, length - 19, -.82 * r);
    ctx.quadraticCurveTo(length - 14, 0, length - 19, .82 * r);
    ctx.bezierCurveTo(length - 44, r * .65, 28, r * 1.16, 2, r);
    ctx.closePath();
    paint(shell, rim, 1.15);
    path([24, -r * .68, length - 24, -r * .52], null, '#fff', 2);
    path([length - 23, -r * .71, length - 22, r * .73], null, '#adb0b4', 1);
    panel(32, r * .36, 10, 3, 1, '#94989e');
    ctx.restore();
  }
  function bearing(at, r, angle) {
    ctx.save();
    ctx.translate(at.x, at.y);
    oval(1, 2, r, r, black);
    oval(0, 0, r, r, gradient(0, -r, 0, 2 * r, '#f5f5f6', '#fff', '#d9d9dc', '#a9aaad'), rim, 1.2);
    oval(0, 0, r * .65, r * .65, gradient(-r, 0, 2 * r, 0, '#46494e', '#101114', '#393b40'), '#fbfbfc', 1.25);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, r * .52, -1.15, 1.15);
    paint(null, '#85888e', 1.25);
    oval(0, 0, r * .26, r * .26, '#35383d', '#676971', .9);
    for (const x of [-r * .82, r * .82]) oval(x, 0, 1.35, 1.35, rim);
    ctx.restore();
  }

  function cube({ x, y, top }) {
    ctx.save();
    ctx.translate(x, y);
    const face = gradient(0, -11, 0, 24, '#edcd9a', '#c99b64');
    panel(-13, -12, 26, 25, 1.6, face, '#997446');
    path([-13, -11, -9, -14, 9, -14, 13, -11], '#f6e2bf', '#bb9568', .8);
    panel(-8, -8, 16, 16, 1, '#f4f4f2');
    panel(-6, -6, 12, 12, 0, '#16181b');
    panel(-4, -4, 4, 4, 0, '#fff');
    panel(top ? -4 : 0, 0, 4, 4, 0, '#fff');
    if (top) panel(1, -3, 3, 3, 0, '#fff');
    ctx.restore();
  }

  function gripper(state) {
    ctx.save();
    ctx.translate(state.x, state.y);
    panel(-11, 6, 22, 14, 4, gradient(-11, 0, 22, 0, rim, '#fff', '#f1f1f2', '#999ba1'), rim);
    panel(-13, 14, 26, 5, 2, black);
    panel(-23, 19, 46, 10, 3, gradient(-23, 0, 46, 0, '#353639', '#161618', '#44454a'), black);
    panel(-6, 22, 12, 3, 1, state.closed === 1 ? '#8bdcff' : '#bfbfc0');
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const x = 13 + 7 * (1 - state.closed);
      panel(x - 4, 26, 11, 6, 1, '#ececef', black);
      path([x, 31, x + 6, 31, x + 6, 46, x + 3, 51, x, 51], black, black);
      panel(x, 39, 2, 11, 1, rim);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawArm(state) {
    const pivot = elbow(state);
    pedestal();
    housing(shoulder, pivot, 21);
    housing(pivot, state, 17);
    cube(state.block);
    gripper(state);
    bearing(shoulder, 24, Math.atan2(pivot.y - shoulder.y, pivot.x - shoulder.x));
    bearing(pivot, 20, Math.atan2(state.y - pivot.y, state.x - pivot.x));
    bearing(state, 14, Math.PI / 2);
  }

  let elapsed = 2.36;
  function draw() {
    const half = 7.74;
    // The second arm waits until the first tool has cleared the shared pad.
    // Reversing the move disassembles the stack without resetting the blocks.
    const t = half - Math.abs(elapsed % (2 * half) - half);
    const leftArm = pose(t, false);
    const rightArm = pose(t - 2.45, true);
    ctx.clearRect(0, 0, 480, 224);
    bench(root.dataset.theme === 'dark');
    oval(leftArm.block.x, floor, 17, 3, '#1718172e');
    oval(480 - rightArm.block.x, floor, 17, 3, '#1718172e');
    drawArm(leftArm);
    ctx.save();
    ctx.translate(480, 0);
    ctx.scale(-1, 1);
    drawArm(rightArm);
    ctx.restore();
  }
  let frame, last, visible = true;
  function animate(time) {
    if (last != null) elapsed += Math.min(time - last, 80) / 1000;
    last = time;
    draw();
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = null;
    if (visible && !document.hidden && !reduce.matches && !root.classList.contains('motion-paused')) {
      frame = requestAnimationFrame(animate);
    }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function ([entry]) {
      visible = entry.isIntersecting;
      sync();
    }).observe(canvas);
  }
  new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('site-motion-change', sync);
  document.addEventListener('visibilitychange', sync);
  draw();
  sync();
})();
