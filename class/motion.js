(() => {
  'use strict';
  const root = document.documentElement;
  const control = document.querySelector('#motion-control');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.hero');
  const picture = hero.querySelector('img');
  const canvas = document.querySelector('#mascot');
  const context = canvas.getContext('2d');
  let visible = false, frame = 0, previous = 0, clock = 0;
  let body, layers;

  function setMotion(paused) {
    root.dataset.motion = paused ? 'paused' : 'playing';
    const label = paused ? '움직임 재생' : '움직임 일시정지';
    control.title = label;
    control.setAttribute('aria-label', label);
    sync();
  }
  setMotion(reduced.matches);
  control.hidden = false;
  control.addEventListener('click', () => setMotion(root.dataset.motion !== 'paused'));
  reduced.addEventListener('change', e => setMotion(e.matches));

  new ResizeObserver(() => {
    hero.parentElement.style.setProperty('--intro-height', hero.offsetHeight + 'px');
  }).observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(hero);
  document.addEventListener('visibilitychange', sync);

  function sync() {
    cancelAnimationFrame(frame);
    if (!body || !visible || document.hidden || root.dataset.motion === 'paused') return;
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  }

  // The asset is laid out on a 1080 x 720 artboard. Cache rigid parts once,
  // keeping the wrist pivot and each floating object independent.
  function prepare() {
    if (!picture.naturalWidth || !context) return;
    const width = picture.currentSrc.includes('assistant-sm') ? 480 : 1080;
    canvas.width = width;
    canvas.height = width * 2 / 3;
    body = document.createElement('canvas');
    body.width = canvas.width;
    body.height = canvas.height;
    const base = body.getContext('2d');
    const scale = width / 1080;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    base.scale(scale, scale);
    base.drawImage(picture, 0, 0, 1080, 720);
    function piece(x, y, w, h, shape) {
      const bitmap = document.createElement('canvas');
      bitmap.width = Math.ceil(w * scale);
      bitmap.height = Math.ceil(h * scale);
      const cut = bitmap.getContext('2d');
      const path = new Path2D(shape || ('M' + x + ' ' + y + 'h' + w + 'v' + h + 'h-' + w + 'Z'));
      cut.scale(scale, scale);
      cut.translate(-x, -y);
      cut.clip(path);
      cut.drawImage(picture, 0, 0, 1080, 720);
      base.save();
      base.clip(path);
      base.clearRect(x, y, w, h);
      base.restore();
      return {bitmap,x,y,w,h};
    }
    layers = {
      hand:piece(220,248,170,160,'M220 306 L275 248 H354 L360 280 Q400 282 369 344 Q371 373 330 392 Q285 414 252 374 L220 350Z'),
      brackets:piece(30,60,250,248,'M30 60H280V260L223 308H30Z'),
      graph:piece(6,449,203,206,'M6 449H175L209 580V655H6Z'),
      play:piece(884,225,196,209),
      spark:piece(858,105,114,107),
      bead:piece(303,99,61,66)
    };
    // Bearing at the joint, visible behind the moving palm.
    base.fillStyle = '#565957';
    base.beginPath();
    base.ellipse(326,377,52,20,-.48,0,Math.PI*2);
    base.fill();
    paint(clock);
    canvas.hidden = false;
    picture.style.visibility = 'hidden';
    sync();
  }

  function place(part, dx, dy, angle = 0, pivotX = part.x + part.w / 2, pivotY = part.y + part.h / 2) {
    context.save();
    context.translate(pivotX + dx, pivotY + dy);
    context.rotate(angle);
    context.drawImage(part.bitmap, part.x - pivotX, part.y - pivotY, part.w, part.h);
    context.restore();
  }

  // LED eyes on the curved display switch from a vertical pill to a short dash.
  function blink(cx, cy, closed) {
    context.save();
    context.translate(cx, cy);
    context.rotate(.275);
    const shade = context.createRadialGradient(0,0,30,0,0,55);
    shade.addColorStop(0,'#0d0e0a');
    shade.addColorStop(.35,'#0d0e0a');
    shade.addColorStop(1,'#0d0e0a00');
    context.fillStyle = shade;
    context.fillRect(-56,-56,112,112);
    context.beginPath();
    const radius = 16 - 11 * closed;
    const length = Math.max(0, 21 - 27 * closed);
    context.lineCap = 'round';
    context.lineWidth = 2 * radius;
    context.strokeStyle = '#ddff14';
    context.shadowColor = '#b2f126';
    context.shadowBlur = 15 * canvas.width / 1080;
    context.moveTo(-12 * closed, -length);
    context.lineTo(12 * closed, length);
    context.stroke();
    context.restore();
  }

  function paint(t) {
    const c = context;
    const {sin, cos, PI} = Math;
    c.clearRect(0,0,1080,720);
    // Small rising squares trace pixel trails in the space between the icons.
    c.save();
    c.fillStyle = '#d1ff56';
    for (const [x,y,size,speed] of [[35,390,12,1],[202,122,9,1.55],[358,238,13,1.34],
      [821,640,10,1.22],[961,578,14,1.07],[1038,256,9,1.52],[599,125,10,1.14]]) {
      const u = (t * speed / 4 + x / 509) % 1;
      for (let j = 0; j < 3; j++) {
        const d = size - 3 * j;
        c.globalAlpha = (.83 - j * .26) * sin(u * PI);
        c.fillRect(x + (j === 1 ? size : 0), y - 124 * u + j * 1.45 * size, d, d);
      }
    }
    c.restore();
    place(layers.brackets, -3 * cos(t * 1.7), 13 * sin(t * 1.7), .07 * sin(t * 1.2));
    place(layers.graph, 6 * sin(t * 1.3), 14 * cos(t * 1.4), .065 * cos(t * 1.4));
    place(layers.play, 6 * sin(t * 1.5), 19 * sin(t * 1.55 + 1), .12 * sin(t * 1.2));
    place(layers.bead, 6 * sin(t * 1.7), 11 * cos(t * 1.8));
    place(layers.spark, 5 * sin(t * 1.2), 8 * cos(t * 2), .2 * sin(t * 1.6));
    c.save();
    c.translate(0, 8 * sin(t * 1.8));
    c.drawImage(body,0,0,1080,720);
    const phase = (t + .26) % 5.6;
    const wave = phase < 2 ? sin(phase * PI / 2) * sin(phase * PI * 2.5) : 0;
    place(layers.hand, 0, 0, .20 * wave, 324, 379);
    const blinkTime = Math.min(Math.abs(t % 5.6 - 1.65), Math.abs(t % 5.6 - 4.5));
    if (blinkTime < .14) {
      const closed = cos(blinkTime * PI / .28) ** 2;
      blink(521,278,closed);
      blink(630,302,closed);
    }
    const glow = c.createRadialGradient(795,61,4,795,61,60);
    glow.addColorStop(0, 'rgba(235,255,150,' + (.3 + .21 * cos(t * 3.1)) + ')');
    glow.addColorStop(1,'#ceff4300');
    c.fillStyle = glow;
    c.fillRect(735,1,120,120);
    c.restore();
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    const dt = now - previous;
    if (dt < 1000 / 30 - 1) return;
    previous = now;
    clock += Math.min(dt,100) / 1000;
    paint(clock);
  }
  picture.addEventListener('load', prepare);
  if (picture.complete) prepare();
})();
