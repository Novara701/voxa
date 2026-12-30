import { useEffect, useRef } from 'react'
export function Wave({ level, active }: { level: number; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    meter = useRef(0)
  meter.current = level
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext('2d')!
    let id = 0,
      energy = 0
    function draw(t = 0) {
      const w = el.clientWidth,
        h = el.clientHeight,
        d = Math.min(window.devicePixelRatio || 1, 2)
      if (!w || !h) return
      if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
        el.width = Math.round(w * d)
        el.height = Math.round(h * d)
      }
      ctx.setTransform(d, 0, 0, d, 0, 0)
      ctx.clearRect(0, 0, w, h)
      energy = energy * 0.86 + Math.min(1, meter.current * 14) * 0.14
      const speed = active ? t / 930 : 0,
        amp = active ? 0.28 + energy * 0.72 : 0.85
      const gradient = ctx.createLinearGradient(0, 0, w, 0)
      ;[
        '#9e87ff00',
        '#aa81f9',
        '#8153f5',
        '#614cf6',
        '#597bff',
        '#7eabff',
        '#8ab9ff00',
      ].forEach((c, i) =>
        gradient.addColorStop([0, 0.12, 0.32, 0.51, 0.68, 0.88, 1][i], c),
      )
      ctx.strokeStyle = gradient
      const bump = (x: number, c: number, s: number) =>
        Math.exp(-(((x - c) / s) ** 2))
      for (let k = 0; k < 3; k++) {
        for (let j = 0; j < 32; j++) {
          const u = j / 31
          ctx.globalAlpha =
            (0.21 + 0.35 * Math.pow(u, 4)) * (k === 2 ? 0.75 : 1)
          ctx.lineWidth = 0.72 + (j === 31 ? 0.68 : 0)
          ctx.beginPath()
          for (let i = 0; i <= 500; i++) {
            const x = i / 500
            const a =
              0.42 * bump(x, 0.21, 0.095) +
              0.94 * bump(x, 0.425, 0.113) +
              0.84 * bump(x, 0.621, 0.097) +
              0.36 * bump(x, 0.795, 0.09) +
              0.08
            const phase =
              2 *
                Math.PI *
                (x * (4.35 + k * 0.32) + 0.26 * Math.sin(x * 7.8 + k * 0.5)) +
              speed * (k === 1 ? -1 : 1)
            const y =
              Math.sin(phase + 1.2 * k + u * 1.24) *
                (k === 2 ? 0.56 : 1) *
                (0.18 + 0.78 * u) +
              0.26 * Math.sin(phase * 0.56 - k + u * 2.1)
            const py = h * 0.5 + amp * h * 0.414 * a * y * (k === 1 ? -1 : 1)
            ctx.lineTo(x * w, py)
          }
          ctx.stroke()
        }
      }
      if (active) id = requestAnimationFrame(draw)
    }
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(id)
      draw()
    })
    ro.observe(el)
    draw()
    return () => {
      ro.disconnect()
      cancelAnimationFrame(id)
    }
  }, [active])
  return <canvas className="wave" aria-hidden="true" ref={canvas} />
}
export function Mini({ values, id }: { values?: number[]; id: string }) {
  const v =
    values ||
    Array.from(
      { length: 48 },
      (_, i) =>
        0.12 +
        Math.abs(Math.sin((i + 1) * id.charCodeAt(0)) * Math.cos(i * 0.33)),
    )
  const max = Math.max(0.001, ...v)
  return (
    <span className="mini" aria-hidden="true">
      {v.map((x, i) => (
        <i
          key={i}
          style={{ height: 3 + 21 * Math.pow(x / max, 0.68) + 'px' }}
        />
      ))}
    </span>
  )
}
