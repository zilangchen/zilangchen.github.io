// A stylized side view inspired by the StrataPose block transfer.
(function () {
  const canvas = document.getElementById('pick-place');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const navy = '#1c3551';
  const steel = '#527292';
  const blue = '#315f8d';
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

  const left = 224, right = 309;
  const shoulder = { x: 67, y: 154 };
  // Minimum-jerk segments maintain zero velocity and acceleration at contact.
  function ease(x) {
    const u = Math.min(1, Math.max(0, x));
    return u * u * u * (10 + u * (6 * u - 15));
  }
  function pose(t) {
    const reverse = t % 10 >= 5;
    const time = t % 5;
    const step = (start, end) => ease((time - start) / (end - start));
    const carry = step(1.55, 3.52);
    const x = left + (right - left) * (reverse ? 1 - carry : carry);
    const closed = step(.73, 1.11) - step(3.96, 4.34);
    const height = 27 * (1 - step(.06, .74) + step(4.34, 5))
      + 38 * (step(1.19, 2.07) - step(3.02, 3.91));
    return { x, y: 134 - height, cubeY: 174 - (closed === 1 ? height : 0), closed,
      target: reverse ? left : right, landing: step(3.78, 4.81) };
  }

  // Two fixed-length links. Choose the elbow above the line to the wrist.
  function elbow(wrist) {
    const dx = wrist.x - shoulder.x, dy = wrist.y - shoulder.y;
    const distance = Math.hypot(dx, dy);
    const upper = 123, lower = 142;
    const a = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const h = Math.sqrt(upper * upper - a * a);
    return { x: shoulder.x + (dx * a + dy * h) / distance,
      y: shoulder.y + (dy * a - dx * h) / distance };
  }

  function bench(state, dark) {
    const edge = dark ? '#516682' : '#b7cbdf';
    const ink = dark ? '#a0cbff' : blue;
    const g = ctx.createRadialGradient(190, 139, 0, 190, 139, 192);
    g.addColorStop(0, dark ? '#22334e' : '#eaf3fc');
    g.addColorStop(1, dark ? '#22334e00' : '#eaf3fc00');
    panel(0, 0, 380, 218, 0, g);
    ctx.save();
    for (let k = -2; k <= 2; k++) {
      ctx.globalAlpha = (.4 - Math.abs(k) * .1);
      path([24, 188 + k * 9, 359, 188 + k * 9], null, edge, .75);
    }
    for (let x = 40; x < 354; x += 25) {
      const skew = (x - 190) / 13;
      path([x - skew, 170, x + skew, 206], null, edge, .8);
    }
    ctx.restore();

    oval(83, 194, 61, 8, '#19396321');
    oval(69, 191, 43, 7, '#24456732');
    for (const x of [left, right]) {
      const target = x === state.target;
      const rim = target ? ink : edge;
      oval(x + 5, 196, 35, 6, '#19396322');
      panel(x - 30, 184, 60, 12, 3, target ? blue : steel);
      path([x - 30, 187, x - 23, 180, x + 23, 180, x + 30, 187, x + 28, 191, x - 28, 191],
        dark ? '#4c637f' : '#e6effa', rim, 1.2);
      path([x - 21, 193, x + 21, 193], null, '#b7d8ff', 1.5);
      if (target) {
        const p = state.landing;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        oval(x, 186, 17 + 24 * p, 4 + 9 * p, null, ink, 1.4);
        ctx.restore();
      }
    }
    oval(state.x + 3, 186, 17, 3, '#17385035');
  }
  function link(start, end, radius) {
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const r = radius;
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(Math.atan2(end.y - start.y, end.x - start.x));
    panel(0, -r + 3, length, r * 2, r, navy);
    const shell = gradient(0, -r, 0, 2 * r, '#d0ddeb', '#ffffff', '#f9fbff', '#d3dfed', '#94abc3');
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(30, -r * 1.1, length - 43, -r * .67, length, -r * .8);
    ctx.lineTo(length, r * .8);
    ctx.bezierCurveTo(length - 40, r * .73, 42, r * 1.02, 0, r);
    ctx.closePath();
    paint(shell, steel, 1.3);
    path([22, r * .65, length - 20, r * .5], null, '#7690ad', 1);
    path([23, -r * .54, length - 22, -r * .47], null, '#fff', 2);
    panel(32, -4, 28, 5, 2.5, blue);
    for (let j = 0; j < 3; j++) panel(35 + j * 4, -2.5, 2, 2, 1, '#b4dcff');
    path([length - 28, -r * .75, length - 30, r * .7], null, '#9bb1c8', 1);
    ctx.restore();
  }
  function joint(at, radius, angle) {
    const r = radius;
    ctx.save();
    ctx.translate(at.x, at.y);
    oval(3, 3, r, r, navy);
    oval(0, 0, r, r, gradient(-r, -r, r, 2 * r, '#fff', '#edf4fd', '#9cb2c9'), steel, 1.4);
    oval(0, 0, r * .72, r * .72, gradient(-r, -r, 2 * r, 2 * r, '#728ead', navy, '#162436'), '#fff', 1.4);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, r * .55, -.85, .85);
    paint(null, '#9dcfff', 2);
    oval(0, 0, r * .3, r * .3, '#eaf1fb', '#9cb2d0');
    oval(0, 0, r * .13, r * .13, steel);
    ctx.restore();
  }
  function cube(x, y) {
    ctx.save();
    ctx.translate(x, y);
    panel(-13, -11, 26, 23, 2, gradient(0, -11, 0, 23, '#537fb7', '#214e88'), '#1f4370');
    path([-13, -11, -8, -15, 9, -15, 13, -11], '#a5ccf7', blue);
    panel(-7, -6, 14, 14, 1, '#f4f8ff');
    // A small square marker echoes the tagged blocks in the film.
    panel(-5, -4, 10, 10, 0, navy);
    panel(-3, -2, 3, 3, 0, '#fff');
    panel(0, 1, 3, 3, 0, '#fff');
    ctx.restore();
  }
  function gripper(state) {
    ctx.save();
    ctx.translate(state.x, state.y);
    panel(-9, 3, 18, 14, 3, steel, navy);
    panel(-21, 14, 42, 9, 3, gradient(-21, 0, 42, 0, steel, navy, steel), navy);
    panel(-9, 16, 18, 4, 2, '#99b5d4');
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const gap = 13 + 9 * (1 - state.closed);
      panel(gap - 6, 20, 12, 6, 1, '#d4e0ec', navy, 1.2);
      path([gap, 25, gap + 5, 25, gap + 5, 43, gap + 2, 47, gap, 47], navy, navy);
      panel(gap, 34, 2.5, 12, 1, state.closed > .96 ? '#90ceff' : steel);
      ctx.restore();
    }
    ctx.restore();
  }

  let elapsed = 2.32;
  function draw() {
    const state = pose(elapsed);
    const pivot = elbow(state);
    const metal = gradient(36, 0, 63, 0, '#97adc4', '#fff', '#e4edf6', '#acc2d9', steel);
    ctx.clearRect(0, 0, 380, 218);
    bench(state, root.dataset.theme === 'dark');
    panel(30, 181, 74, 13, 5, navy);
    panel(33, 178, 68, 10, 4, metal, steel, 1.3);
    panel(37, 174, 60, 7, 3, blue);
    panel(41, 149, 52, 26, 6, metal, steel, 1.4);
    link(shoulder, pivot, 18);
    link(pivot, state, 14);
    cube(state.x, state.cubeY);
    gripper(state);
    joint(shoulder, 22, Math.atan2(pivot.y - shoulder.y, pivot.x - shoulder.x));
    joint(pivot, 18, Math.atan2(state.y - pivot.y, state.x - pivot.x));
    joint(state, 13, Math.PI / 2);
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
