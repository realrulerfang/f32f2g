
(() => {
  const canvas = document.getElementById("field");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  let w, h;
  let animation;

  function resize() {
    w = Math.ceil(window.innerWidth / 3);
    h = Math.ceil(window.innerHeight / 3);

    canvas.width = w;
    canvas.height = h;
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";

    ctx.imageSmoothingEnabled = false;
  }

  function draw(time) {
    const t = time * 0.00025;

    ctx.clearRect(0, 0, w, h);

    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const nx = (x - w / 2) / (w / 2);
        const ny = (y - h / 2) / (h / 2);

        const distance = Math.sqrt(nx * nx + ny * ny);

        const wave =
          Math.sin(x * 0.045 + t * 4) +
          Math.cos(y * 0.055 - t * 3) +
          Math.sin((x + y) * 0.025 + t * 2);

        const intensity = Math.max(0, wave / 3);
        const alpha = intensity * 0.22 *
          Math.min(1, distance * 1.5);

        if (alpha < 0.015) continue;

        ctx.fillStyle = `rgba(55, 110, 255, ${alpha})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }

    animation = requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener("resize", resize);
  animation = requestAnimationFrame(draw);

  window.addEventListener("pagehide", () => {
    cancelAnimationFrame(animation);
  });
})();
