(() => {
  const canvas = document.getElementById('field');
  if (!canvas) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let frame = 0;
  let start = 0;
  let dpr = 1;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function draw(now) {
    if (!start) start = now;
    const t = reducedMotion ? 0 : (now - start) * 0.00022;
    ctx.clearRect(0, 0, width, height);

    const spacing = width < 700 ? 12 : 10;
    const dot = width < 700 ? 1.15 : 1.35;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const radiusX = Math.max(width * 0.54, 420);
    const radiusY = Math.max(height * 0.62, 320);

    for (let y = 8; y < height; y += spacing) {
      for (let x = 8; x < width; x += spacing) {
        const nx = (x - cx) / radiusX;
        const ny = (y - cy) / radiusY;
        const distance = Math.sqrt(nx * nx + ny * ny);
        const edge = Math.max(0, 1 - distance);
        if (edge <= 0) continue;

        const wave = Math.sin(x * 0.018 + t * 2.8) * 0.5
          + Math.cos(y * 0.021 - t * 2.1) * 0.35
          + Math.sin((x + y) * 0.009 + t * 1.3) * 0.15;
        const pattern = 0.35 + (wave + 1) * 0.325;
        const alpha = Math.pow(edge, 1.7) * pattern * 0.24;
        if (alpha < 0.012) continue;

        ctx.fillStyle = `rgba(42, 105, 255, ${alpha})`;
        ctx.fillRect(Math.round(x), Math.round(y), dot, dot);
      }
    }

    if (!reducedMotion) frame = window.requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  if (reducedMotion) draw(0);
  else frame = window.requestAnimationFrame(draw);

  window.addEventListener('pagehide', () => {
    if (frame) window.cancelAnimationFrame(frame);
  }, { once: true });
})();
