(() => {
  const canvas = document.getElementById('rain');
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;
  const rand = (min, max) => min + Math.random() * (max - min);
  const frameTime = 1000 / 24;
  let width, height, scale, streams, pixels;
  let frame = 0, last = 0, elapsed = 0;

  // Cache each column so a frame only needs one image draw per stream.
  function paintStream(stream) {
    const size = Math.round(rand(11, width < 600 ? 15 : 18));
    const gap = size + 5;
    const rows = Math.floor(rand(9, 23));
    const bitmap = stream.bitmap;
    stream.length = rows * gap + 12;
    stream.speed = rand(38, 98) * size / 14;
    bitmap.width = Math.ceil(36 * scale);
    bitmap.height = Math.ceil(stream.length * scale);
    const brush = bitmap.getContext('2d');
    brush.scale(scale, scale);
    brush.font = '600 ' + size + 'px ui-monospace, Menlo, monospace';
    brush.textAlign = 'center';
    brush.textBaseline = 'middle';
    brush.fillStyle = '#c6ff3d';
    const brightness = rand(.28, .42);
    for (let i = 0; i < rows; i++) {
      brush.globalAlpha = brightness * Math.pow((i + 1) / rows, .82) * rand(.78, 1);
      if (i === rows - 1) {
        brush.globalAlpha = rand(.65, .9);
        brush.fillStyle = '#e7ff9c';
        brush.shadowBlur = 7 * scale;
        brush.shadowColor = '#b9ff31';
      }
      brush.fillText(String.fromCharCode(65 + Math.floor(Math.random() * 26)), 18, 6 + (i + .5) * gap);
    }
  }

  function draw(dt) {
    elapsed += dt;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    for (const stream of streams) {
      stream.y += stream.speed * dt;
      if (stream.y > height) {
        paintStream(stream);
        stream.y = -stream.length - rand(0, height * .22);
      }
      ctx.drawImage(stream.bitmap, stream.x - 18, stream.y, 36, stream.length);
    }
    ctx.fillStyle = '#caff59';
    for (const pixel of pixels) {
      pixel.y -= dt * pixel.speed;
      if (pixel.y < -5) pixel.y = height + 5;
      const phase = elapsed * pixel.rate + pixel.phase;
      ctx.globalAlpha = .36 + .32 * Math.sin(phase);
      ctx.fillRect(Math.round(pixel.x + 10 * Math.sin(phase * .4)), Math.round(pixel.y), pixel.size, pixel.size);
    }
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!w || !h || (w === width && h === height && ratio === scale)) return;
    const keep = width === w && scale === ratio;
    width = w;
    height = h;
    scale = ratio;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // Mobile browser controls often resize just the height while scrolling.
    if (!keep) {
      const spacing = w < 600 ? 23 : 30;
      streams = Array.from({length: Math.ceil(w / spacing)}, (_, i) => {
        const stream = {bitmap: document.createElement('canvas'), x: (i + rand(.3, .7)) * spacing};
        paintStream(stream);
        stream.y = rand(-stream.length * .85, h * .96);
        return stream;
      });
      pixels = Array.from({length: Math.ceil(w * h / 21000)}, () => ({
        x: rand(0, w), y: rand(0, h), size: Math.floor(rand(2, 5)),
        speed: rand(6, 24), rate: rand(1.3, 3), phase: rand(0, 2 * Math.PI)
      }));
    }
    draw(0);
  }

  function animate(time) {
    frame = requestAnimationFrame(animate);
    const delta = time - last;
    if (delta < frameTime || !streams) return;
    last = time - delta % frameTime;
    draw(Math.min(.1, frameTime * Math.floor(delta / frameTime) / 1000));
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    if (document.hidden || root.dataset.motion === 'paused') return;
    last = performance.now();
    frame = requestAnimationFrame(animate);
  }

  new MutationObserver(syncMotion).observe(root, {attributes: true, attributeFilter: ['data-motion']});
  document.addEventListener('visibilitychange', syncMotion);
  new ResizeObserver(resize).observe(canvas);
  resize();
  syncMotion();
})();
