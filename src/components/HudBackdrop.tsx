import { useEffect, useRef } from 'react';
import type { LookConfig, VoiceState } from '../types';
import { derivePalette, withAlpha } from '../theme';

interface HudBackdropProps {
  look: LookConfig;
  voiceState: VoiceState;
  pulseTrigger: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  speed: number;
}

export function HudBackdrop({ look, voiceState, pulseTrigger }: HudBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lookRef = useRef(look);
  const voiceRef = useRef(voiceState);
  const pulseRef = useRef(0);
  const cursorRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 });

  useEffect(() => {
    lookRef.current = look;
  }, [look]);

  useEffect(() => {
    voiceRef.current = voiceState;
  }, [voiceState]);

  useEffect(() => {
    if (pulseTrigger > 0) {
      pulseRef.current = 1;
    }
  }, [pulseTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars: Star[] = Array.from({ length: 120 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.4,
      a: 0.15 + Math.random() * 0.55,
      speed: 0.00015 + Math.random() * 0.0004,
    }));

    const onMouseMove = (e: MouseEvent) => {
      cursorRef.current.tx = e.clientX / Math.max(1, window.innerWidth);
      cursorRef.current.ty = e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener('mousemove', onMouseMove);

    let rafId = 0;
    let t = 0;
    let lastTs = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const curLook = lookRef.current;
      const p = derivePalette(curLook.accent);
      const motionMult =
        curLook.motion === 'full' ? 1 : curLook.motion === 'calm' ? 0.35 : 0;
      const glowMult = Math.max(0.15, curLook.glow / 70);

      t += dt * motionMult;
      pulseRef.current = Math.max(0, pulseRef.current - dt * 1.4);

      const cur = cursorRef.current;
      cur.x += (cur.tx - cur.x) * Math.min(1, dt * 5);
      cur.y += (cur.ty - cur.y) * Math.min(1, dt * 5);

      const w = window.innerWidth;
      const h = window.innerHeight;
      const parX = curLook.parallax ? (cur.x - 0.5) * -18 : 0;
      const parY = curLook.parallax ? (cur.y - 0.5) * -12 : 0;

      // Ground fill
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      // Core focal point (center of viewport, subtly shifted upward for dock balance)
      const cx = w * 0.5 + parX * 0.4;
      const cy = h * 0.47 + parY * 0.4;

      // Radial ambient light behind core
      const vState = voiceRef.current;
      const stateColor =
        vState === 'listening'
          ? p.green
          : vState === 'speaking'
            ? p.amb
            : p.pri;

      const rad = Math.min(w, h) * 0.62;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, withAlpha(stateColor, 0.14 * glowMult + pulseRef.current * 0.08));
      grad.addColorStop(0.42, withAlpha(p.pri, 0.06 * glowMult));
      grad.addColorStop(1, withAlpha(p.bg, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Pattern layer
      if (curLook.backdrop === 'grid') {
        const step = 48;
        const ox = ((parX * 0.6) % step + step) % step;
        const oy = ((parY * 0.6) % step + step) % step;
        ctx.strokeStyle = withAlpha(p.borderB, 0.18);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = ox - step; x < w + step; x += step) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        }
        for (let y = oy - step; y < h + step; y += step) {
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
        ctx.stroke();

        // Subtle intersection ticks
        ctx.fillStyle = withAlpha(p.pri, 0.16);
        for (let x = ox - step; x < w + step; x += step * 2) {
          for (let y = oy - step; y < h + step; y += step * 2) {
            ctx.fillRect(x - 1, y - 1, 2, 2);
          }
        }
      } else if (curLook.backdrop === 'hex') {
        const r = 34;
        const dx = r * 1.5;
        const dy = r * Math.sqrt(3);
        ctx.strokeStyle = withAlpha(p.borderB, 0.22);
        ctx.lineWidth = 1;
        const offX = parX * 0.5;
        const offY = parY * 0.5;
        const cols = Math.ceil(w / dx) + 2;
        const rows = Math.ceil(h / dy) + 2;
        ctx.beginPath();
        for (let col = -1; col < cols; col++) {
          for (let row = -1; row < rows; row++) {
            const hx = col * dx + offX;
            const hy = row * dy + (col % 2 ? dy / 2 : 0) + offY;
            for (let i = 0; i < 6; i++) {
              const a = (Math.PI / 3) * i;
              const px = hx + r * Math.cos(a);
              const py = hy + r * Math.sin(a);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          }
        }
        ctx.stroke();
      } else if (curLook.backdrop === 'stars') {
        for (const s of stars) {
          const sx = ((s.x + t * s.speed * 0.25) % 1) * w + parX * (0.2 + s.r * 0.25);
          const sy = s.y * h + parY * (0.2 + s.r * 0.25);
          const twinkle = 0.7 + 0.3 * Math.sin(t * 2 + s.x * 40);
          ctx.fillStyle = withAlpha(p.white, s.a * twinkle);
          ctx.beginPath();
          ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Guide circles around the core
      const baseR = Math.min(w * 0.34, h * 0.38);
      ctx.save();
      ctx.setLineDash([4, 8]);
      ctx.strokeStyle = withAlpha(p.pri, 0.14 * glowMult);
      ctx.lineWidth = 1;
      for (const mult of [1.08, 1.38, 1.72]) {
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * mult, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // Connector lines tying visible side panels to the core (Mark LVIII signature)
      if (w >= 960) {
        const anchors: Array<{ x: number; y: number; visible: boolean }> = [
          { x: 280, y: h * 0.22, visible: curLook.modules.systems },
          { x: 280, y: h * 0.56, visible: curLook.modules.environment },
          { x: 280, y: h * 0.77, visible: curLook.modules.network },
          { x: w - 340, y: h * 0.28, visible: true },
          { x: w - 340, y: h * 0.74, visible: curLook.modules.tasks },
        ];

        anchors.forEach((pt, idx) => {
          if (!pt.visible) return;
          const midX = pt.x < cx ? pt.x + (cx - pt.x) * 0.38 : pt.x - (pt.x - cx) * 0.38;
          ctx.strokeStyle = withAlpha(p.pri, 0.18 * glowMult);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(midX, pt.y);
          ctx.lineTo(cx, cy);
          ctx.stroke();

          // Anchor terminal node
          ctx.fillStyle = withAlpha(p.pri, 0.55);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
          ctx.fill();

          // Traveling pulse dot along the connector
          if (motionMult > 0) {
            const speed = vState === 'thinking' || vState === 'speaking' ? 0.65 : 0.22;
            const u = (t * speed + idx * 0.19) % 1;
            let px: number;
            let py: number;
            if (u < 0.42) {
              const f = u / 0.42;
              px = pt.x + (midX - pt.x) * f;
              py = pt.y;
            } else {
              const f = (u - 0.42) / 0.58;
              px = midX + (cx - midX) * f;
              py = pt.y + (cy - pt.y) * f;
            }
            ctx.fillStyle = withAlpha(stateColor, 0.8 * glowMult);
            ctx.beginPath();
            ctx.arc(px, py, 2.2 + pulseRef.current * 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      // Soft outer vignette
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.35,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.78
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.58)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  );
}
