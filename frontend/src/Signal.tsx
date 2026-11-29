import { useEffect, useRef } from "react";
// Orthographic projection of a sampled signal. All artwork is drawn locally.
export function Signal() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect(),
        d = window.devicePixelRatio || 1;
      el.width = r.width * d;
      el.height = r.height * d;
      const ctx = el.getContext("2d");
      if (!ctx) return;
      ctx.scale(d, d);
      ctx.scale(r.width / 480, r.height / 172);
      const project = (x: number, y: number, z: number) => [
        250 + x * 5.6 + y * 3.7,
        123 + y * 1.65 - x * 0.9 - z,
      ];
      const h = (x: number, y: number) =>
        13 +
        65 * Math.exp(-((x - 4) ** 2 / 100 + (y + 4) ** 2 / 96)) +
        26 * Math.sin(x * 0.16 + y * 0.13) * Math.exp(-(x * x + y * y) / 650);
      for (let y = -21; y <= 21; y += 1.3) {
        ctx.beginPath();
        for (let x = -30; x <= 30; x += 1) {
          const [a, b] = project(x, y, h(x, y));
          if (x === -30) ctx.moveTo(a, b);
          else ctx.lineTo(a, b);
        }
        ctx.strokeStyle = "rgba(122,241,182," + (0.28 + (y + 21) / 105) + ")";
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
      for (let x = -30; x <= 30; x += 1.7) {
        ctx.beginPath();
        for (let y = -21; y <= 21; y++) {
          const [a, b] = project(x, y, h(x, y));
          if (y === -21) ctx.moveTo(a, b);
          else ctx.lineTo(a, b);
        }
        ctx.strokeStyle = "rgba(92,218,159,.31)";
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
      for (const [x, y] of [
        [4, -5],
        [-15, 8],
        [19, 10],
      ]) {
        const [a, b] = project(x, y, h(x, y));
        ctx.strokeStyle = "#81c8a4";
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.lineTo(a, b - 20);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(a, b, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = "#c4ffd8";
        ctx.fill();
      }
    };
    const obs = new ResizeObserver(draw);
    obs.observe(ref.current!);
    draw();
    return () => obs.disconnect();
  }, []);
  return <canvas ref={ref} className="signal" aria-hidden="true" />;
}
