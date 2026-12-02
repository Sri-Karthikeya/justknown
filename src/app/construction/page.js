

'use client'

import { useEffect, useRef, useState } from 'react'

export default function Construction() {
  const canvasRef = useRef(null)
  const [time, setTime] = useState({ d: '--', h: '--', m: '--', s: '--' })

  // Countdown
  useEffect(() => {
    const launch = new Date('2026-06-10T09:00:00')
    const pad = (n) => String(n).padStart(2, '0')
    const tick = () => {
      const diff = launch - new Date()
      if (diff <= 0) return
      setTime({
        d: pad(Math.floor(diff / 86400000)),
        h: pad(Math.floor(diff / 3600000) % 24),
        m: pad(Math.floor(diff / 60000) % 60),
        s: pad(Math.floor(diff / 1000) % 60),
      })
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  // Canvas aurora + particles
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let raf
    let W, H
    let pts = []

    const resize = () => {
      W = canvas.width = window.innerWidth
      H = canvas.height = window.innerHeight
      pts = Array.from({ length: 55 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.2,
        vy: (Math.random() - 0.5) * 0.2,
        r: Math.random() * 1.3 + 0.3,
        o: Math.random() * 0.45 + 0.1,
      }))
    }

    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#08090c'
      ctx.fillRect(0, 0, W, H)

      const t = Date.now() / 1000
      const orbs = [
        { x: -80 + Math.sin(t * 0.07) * 40, y: -60 + Math.cos(t * 0.05) * 30, r: 240, color: 'rgba(124,106,247,0.09)' },
        { x: W + 50 + Math.sin(t * 0.06 + 2) * 35, y: H * 0.6 + Math.cos(t * 0.04 + 2) * 25, r: 200, color: 'rgba(61,232,200,0.07)' },
        { x: W * 0.45 + Math.sin(t * 0.05 + 4) * 30, y: H + 40 + Math.cos(t * 0.06 + 4) * 20, r: 180, color: 'rgba(124,106,247,0.06)' },
      ]

      orbs.forEach(({ x, y, r, color }) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, color)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      })

      pts.forEach((p) => {
        p.x += p.vx
        p.y += p.vy
        if (p.x < 0 || p.x > W) p.vx *= -1
        if (p.y < 0 || p.y > H) p.vy *= -1
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${p.o})`
        ctx.fill()
      })

      raf = requestAnimationFrame(draw)
    }

    resize()
    draw()
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  const tags = ['Previous Papers', 'Mock Tests', 'Syllabus PDF', 'Rank Predictor', 'Study Notes']

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        html, body {
          height: 100%;
          overflow: hidden;
          background: #08090c;
        }

        /* Scrollable on mobile if content overflows */
        @media (max-height: 640px) {
          html, body { overflow: auto; }
        }

        .c-page {
          position: fixed;
          inset: 0;
          z-index: 99999;
          background: #08090c;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
        }

        .c-canvas {
          position: fixed;
          inset: 0;
          z-index: 0;
          pointer-events: none;
        }

        .c-inner {
          position: relative;
          z-index: 1;
          text-align: center;
          padding: 3rem 1.5rem;
          width: 100%;
          max-width: 420px;
          margin: auto;
          font-family: 'DM Sans', sans-serif;
        }

        .c-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 10px;
          font-weight: 500;
          letter-spacing: .18em;
          text-transform: uppercase;
          color: #5a5a72;
          margin-bottom: 2rem;
          opacity: 0;
          animation: c-rise .7s .1s ease forwards;
        }

        .c-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #3de8c8;
          animation: c-blink 2s ease-in-out infinite;
        }
        @keyframes c-blink { 0%,100%{opacity:.2} 50%{opacity:1} }

        .c-h1 {
          font-family: 'DM Serif Display', serif;
          font-size: clamp(1.9rem, 8vw, 2.8rem);
          font-weight: 400;
          line-height: 1.15;
          color: #e8e8ef;
          margin-bottom: .9rem;
          letter-spacing: -.02em;
          opacity: 0;
          animation: c-rise .8s .22s ease forwards;
        }

        .c-h1 em {
          font-style: italic;
          background: linear-gradient(135deg, #7c6af7 0%, #3de8c8 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .c-sub {
          font-size: .85rem;
          color: #4e4e63;
          line-height: 1.8;
          margin-bottom: 2.4rem;
          font-weight: 300;
          opacity: 0;
          animation: c-rise .8s .36s ease forwards;
        }

        .c-timer {
          display: flex;
          gap: 8px;
          justify-content: center;
          align-items: center;
          margin-bottom: 2.4rem;
          opacity: 0;
          animation: c-rise .8s .5s ease forwards;
        }

        .c-tu {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0;
          min-width: 54px;
        }

        .c-tn {
          font-family: 'DM Serif Display', serif;
          font-size: clamp(1.6rem, 5vw, 1.9rem);
          color: #e8e8ef;
          line-height: 1;
          font-variant-numeric: tabular-nums;
          padding-bottom: 8px;
          border-bottom: 1px solid rgba(255,255,255,0.07);
          width: 100%;
          text-align: center;
        }

        .c-tl {
          font-size: 8px;
          letter-spacing: .14em;
          text-transform: uppercase;
          color: #3a3a50;
          margin-top: 8px;
          font-weight: 500;
        }

        .c-sep {
          font-size: 1.4rem;
          color: rgba(255,255,255,0.1);
          margin-bottom: 18px;
          line-height: 1;
        }

        .c-bar {
          width: min(280px, 78vw);
          margin: 0 auto 2rem;
          opacity: 0;
          animation: c-rise .8s .64s ease forwards;
        }

        .c-bar-row {
          display: flex;
          justify-content: space-between;
          font-size: 9px;
          color: #3a3a50;
          letter-spacing: .07em;
          margin-bottom: 7px;
          text-transform: uppercase;
          font-weight: 500;
        }

        .c-bar-track {
          height: 1px;
          background: rgba(255,255,255,0.05);
          border-radius: 1px;
          overflow: hidden;
        }

        .c-bar-fill {
          height: 100%;
          width: 0;
          background: linear-gradient(90deg, #7c6af7, #3de8c8);
          border-radius: 1px;
          animation: c-barfill 2s 1.2s cubic-bezier(.4,0,.2,1) forwards;
        }
        @keyframes c-barfill { to { width: 82%; } }

        .c-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          justify-content: center;
          opacity: 0;
          animation: c-rise .8s .78s ease forwards;
        }

        .c-tag {
          font-size: 9px;
          color: #3a3a50;
          border: 1px solid rgba(255,255,255,0.06);
          padding: 4px 10px;
          border-radius: 100px;
          letter-spacing: .06em;
          font-weight: 400;
          text-transform: uppercase;
          transition: border-color .3s, color .3s;
        }

        .c-tag:hover {
          border-color: rgba(124,106,247,.35);
          color: #7c6af7;
        }

        .c-note {
          margin-top: 2.4rem;
          font-size: 9px;
          color: rgba(58,58,80,.5);
          letter-spacing: .1em;
          text-transform: uppercase;
          opacity: 0;
          animation: c-rise .8s .9s ease forwards;
        }

        .c-note strong {
          color: rgba(124,106,247,.6);
          font-weight: 500;
        }

        @keyframes c-rise {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div className="c-page">
        <canvas ref={canvasRef} className="c-canvas" />
        <div className="c-inner">

          <div className="c-eyebrow">
            <span className="c-dot" />
            Launching June 10
          </div>

          <h1 className="c-h1">
            We're building<br />
            something <em>brilliant</em>
          </h1>

          <p className="c-sub">
            AP ECET 2027 preparation — free papers,<br />
            mock tests, syllabus &amp; rank predictor.
          </p>

          <div className="c-timer">
            {[['d', 'Days'], ['h', 'Hours'], ['m', 'Mins'], ['s', 'Secs']].map(([key, label], i) => (
              <>
                {i > 0 && <span className="c-sep" key={`sep-${i}`}>·</span>}
                <div className="c-tu" key={key}>
                  <span className="c-tn">{time[key]}</span>
                  <span className="c-tl">{label}</span>
                </div>
              </>
            ))}
          </div>

          <div className="c-bar">
            <div className="c-bar-row">
              <span>Build progress</span>
              <span>82%</span>
            </div>
            <div className="c-bar-track">
              <div className="c-bar-fill" />
            </div>
          </div>

          <div className="c-tags">
            {['Previous Papers', 'Mock Tests', 'Syllabus PDF', 'Rank Predictor', 'Study Notes'].map(t => (
              <span className="c-tag" key={t}>{t}</span>
            ))}
          </div>

          <p className="c-note">Launching <strong>June 10</strong> — stay tuned</p>

        </div>
      </div>
    </>
  )
}