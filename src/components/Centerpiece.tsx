import { useEffect, useRef } from 'react';
import type { LookConfig, SystemInfo, VoiceState } from '../types';
import { derivePalette, withAlpha } from '../theme';

interface CenterpieceProps {
  look: LookConfig;
  voiceState: VoiceState;
  audioLevel: number; // 0..1
  assistantName: string;
  systemInfo: SystemInfo | null;
}

// 3D rotation helpers matching gui/reactor.py
function rotX(x: number, y: number, z: number, a: number): [number, number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
}
function rotY(x: number, y: number, z: number, a: number): [number, number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c + z * s, y, -x * s + z * c];
}
function rotZ(x: number, y: number, z: number, a: number): [number, number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c, z];
}

export function Centerpiece({
  look,
  voiceState,
  audioLevel,
  assistantName,
  systemInfo,
}: CenterpieceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lookRef = useRef(look);
  const voiceRef = useRef(voiceState);
  const audioRef = useRef(audioLevel);
  const nameRef = useRef(assistantName);
  const sysRef = useRef(systemInfo);
  const cursorRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const bootProgressRef = useRef(look.boot ? 0 : 1);

  useEffect(() => {
    lookRef.current = look;
  }, [look]);
  useEffect(() => {
    voiceRef.current = voiceState;
  }, [voiceState]);
  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);
  useEffect(() => {
    nameRef.current = assistantName;
  }, [assistantName]);
  useEffect(() => {
    sysRef.current = systemInfo;
  }, [systemInfo]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      cursorRef.current.tx = ((e.clientX - (rect.left + rect.width / 2)) / Math.max(1, window.innerWidth)) * 2;
      cursorRef.current.ty = ((e.clientY - (rect.top + rect.height / 2)) / Math.max(1, window.innerHeight)) * 2;
    };
    window.addEventListener('mousemove', onMove);

    let rafId = 0;
    let t = 0;
    let lastTs = performance.now();
    let smoothLevel = 0;
    let blinkTimer = 3.2;
    let blinkPhase = 0;

    const drawArcCore = (
      w: number,
      h: number,
      cx: number,
      cy: number,
      R: number,
      tNow: number,
      lvl: number,
      p: ReturnType<typeof derivePalette>,
      stateColor: string,
      glow: number,
      boot: number
    ) => {
      const scale = 0.72 + 0.28 * boot;
      const r = R * scale;
      const sys = sysRef.current;
      const cpuPct = sys?.cpuPercent ?? 0;
      const memPct = sys?.memoryPercent ?? 0;

      // Subtle atmospheric halo
      const halo = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.18);
      halo.addColorStop(0, withAlpha(stateColor, (0.2 + lvl * 0.22) * glow));
      halo.addColorStop(0.55, withAlpha(p.pri, 0.06 * glow));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // 1. Outer bearing degree scale
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = withAlpha(p.pri, 0.35 * boot);
      for (let deg = 0; deg < 360; deg += 3) {
        const rad = (deg * Math.PI) / 180;
        const isMajor = deg % 30 === 0;
        const isMid = deg % 15 === 0;
        const rIn = r * (isMajor ? 0.92 : isMid ? 0.945 : 0.965);
        const rOut = r * 0.99;
        ctx.lineWidth = isMajor ? 1.5 : 0.8;
        ctx.strokeStyle = withAlpha(
          isMajor ? p.white : p.pri,
          (isMajor ? 0.65 : isMid ? 0.38 : 0.22) * boot
        );
        ctx.beginPath();
        ctx.moveTo(Math.cos(rad) * rIn, Math.sin(rad) * rIn);
        ctx.lineTo(Math.cos(rad) * rOut, Math.sin(rad) * rOut);
        ctx.stroke();

        if (isMajor && r > 125) {
          ctx.fillStyle = withAlpha(p.textDim, 0.82 * boot);
          ctx.font = '500 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const lx = Math.cos(rad) * (r * 1.045);
          const ly = Math.sin(rad) * (r * 1.045);
          ctx.fillText(String(deg).padStart(3, '0'), lx, ly);
        }
      }
      ctx.restore();

      // 2. Rotating segmented tactical rings
      const vState = voiceRef.current;
      const speedMult = vState === 'thinking' ? 2.4 : vState === 'speaking' ? 1.55 : 1;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tNow * 0.22 * speedMult);
      ctx.strokeStyle = withAlpha(p.pri, 0.52 * boot);
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a0 = i * (Math.PI / 2) + 0.16;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.84, a0, a0 + Math.PI / 2 - 0.32);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-tNow * 0.38 * speedMult);
      ctx.strokeStyle = withAlpha(stateColor, 0.42 * boot);
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const a0 = i * (Math.PI / 3) + 0.12;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.76, a0, a0 + Math.PI / 3 - 0.36);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Thick CPU (left) & Memory (right) telemetry arcs with live readouts
      const arcR = r * 0.65;
      const arcWidth = Math.max(6, r * 0.045);
      // Track arcs
      ctx.lineCap = 'butt';
      ctx.strokeStyle = withAlpha(p.borderB, 0.35 * boot);
      ctx.lineWidth = arcWidth;
      // Left track (CPU: 135° to 225°)
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, (132 * Math.PI) / 180, (228 * Math.PI) / 180);
      ctx.stroke();
      // Right track (MEM: -48° to +48°)
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, (-48 * Math.PI) / 180, (48 * Math.PI) / 180);
      ctx.stroke();

      // Left value (CPU)
      const cpuCol = cpuPct >= 85 ? p.amb : p.pri;
      const cpuSpan = (cpuPct / 100) * ((96 * Math.PI) / 180) * boot;
      ctx.strokeStyle = cpuCol;
      ctx.shadowColor = cpuCol;
      ctx.shadowBlur = 10 * glow;
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, (228 * Math.PI) / 180 - cpuSpan, (228 * Math.PI) / 180);
      ctx.stroke();

      // Right value (MEM)
      const memCol = memPct >= 85 ? p.amb : p.pri;
      const memSpan = (memPct / 100) * ((96 * Math.PI) / 180) * boot;
      ctx.strokeStyle = memCol;
      ctx.shadowColor = memCol;
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, (-48 * Math.PI) / 180, (-48 * Math.PI) / 180 + memSpan);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // CPU & MEM labels positioned inside the arc flanks
      if (r > 110) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = withAlpha(p.textDim, 0.9 * boot);
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillText('CPU', cx - arcR * 0.78, cy - 10);
        ctx.fillText('MEM', cx + arcR * 0.78, cy - 10);

        ctx.fillStyle = cpuPct >= 85 ? p.amb : p.white;
        ctx.font = `600 ${Math.max(12, Math.round(r * 0.082))}px "JetBrains Mono", monospace`;
        ctx.fillText(`${cpuPct}%`, cx - arcR * 0.78, cy + 7);

        ctx.fillStyle = memPct >= 85 ? p.amb : p.white;
        ctx.fillText(`${memPct}%`, cx + arcR * 0.78, cy + 7);
      }

      // 4. Subtle radar sweep wedge inside the inner ring
      const sweepAngle = tNow * 0.95;
      const sweepR = r * 0.56;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sweepAngle);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, sweepR);
      sg.addColorStop(0, withAlpha(stateColor, 0.02));
      sg.addColorStop(1, withAlpha(stateColor, 0.2 * glow * boot));
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sweepR, -0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = withAlpha(stateColor, 0.6 * boot);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sweepR, 0);
      ctx.stroke();
      ctx.restore();

      // 5. Inner housing circle + crosshair ticks
      ctx.strokeStyle = withAlpha(stateColor, 0.6 * boot);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = withAlpha(p.pri, 0.25 * boot);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
      ctx.stroke();

      // 6. Central voice waveform line (live audio amplitude + state hue)
      const waveW = r * 0.74;
      const wavePoints = 48;
      ctx.beginPath();
      ctx.strokeStyle = stateColor;
      ctx.lineWidth = 2;
      ctx.shadowColor = stateColor;
      ctx.shadowBlur = (8 + lvl * 14) * glow;
      for (let i = 0; i <= wavePoints; i++) {
        const u = i / wavePoints;
        const x = cx - waveW / 2 + u * waveW;
        const env = Math.sin(u * Math.PI);
        const amp =
          (vState === 'idle' ? 3.5 : 8 + lvl * r * 0.22) *
          env *
          boot;
        const y =
          cy +
          Math.sin(u * 14 + tNow * (vState === 'speaking' ? 14 : 7)) * amp * 0.7 +
          Math.sin(u * 29 - tNow * 11) * amp * 0.3;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 7. Assistant name + state subtitle inside the bottom of the inner core
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = withAlpha(p.white, 0.92 * boot);
      ctx.font = `600 ${Math.max(13, Math.round(r * 0.11))}px "Barlow Condensed", sans-serif`;
      ctx.fillText(nameRef.current.toUpperCase(), cx, cy + r * 0.27);

      const stateLabel =
        vState === 'listening'
          ? 'LISTENING'
          : vState === 'speaking'
            ? 'SPEAKING'
            : vState === 'thinking'
              ? 'PROCESSING'
              : 'STANDBY';
      ctx.fillStyle = withAlpha(stateColor, 0.88 * boot);
      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.fillText(stateLabel, cx, cy + r * 0.385);

      // Clean unused param lint note
      void w;
      void h;
    };

    const drawReactor3D = (
      cx: number,
      cy: number,
      R: number,
      tNow: number,
      lvl: number,
      p: ReturnType<typeof derivePalette>,
      stateColor: string,
      glow: number,
      boot: number
    ) => {
      const pitch = (17 * Math.PI) / 180;
      const camD = 4.2;
      const sphereR = 0.46;
      const floorY = -0.92;
      const speedMult = voiceRef.current === 'thinking' ? 2.1 : voiceRef.current === 'speaking' ? 1.5 : 1;

      const project = (x: number, y: number, z: number) => {
        const [, py, pz] = rotX(x, y, z, pitch);
        const s = camD / Math.max(0.5, camD - pz);
        return {
          sx: cx + x * s * R * 0.88,
          sy: cy - py * s * R * 0.88,
          z: pz,
          s,
        };
      };

      const draw3DRing = (
        pts: Array<[number, number, number]>,
        color: string,
        lineWidth: number,
        baseAlpha: number
      ) => {
        for (let i = 0; i < pts.length; i++) {
          const a = project(...pts[i]);
          const b = project(...pts[(i + 1) % pts.length]);
          const depth = (a.z + b.z) * 0.5;
          const depthFade = Math.max(0.18, Math.min(1, 0.58 + depth * 0.45));
          ctx.strokeStyle = withAlpha(color, baseAlpha * depthFade * boot);
          ctx.lineWidth = lineWidth * (0.7 + depthFade * 0.45);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      };

      // 1. Floor projector platform rings + radial audio spectrum ticks
      const floorRadii = [0.42, 0.72, 0.94];
      for (const fr of floorRadii) {
        const ring: Array<[number, number, number]> = [];
        for (let i = 0; i < 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          ring.push([Math.cos(a) * fr, floorY, Math.sin(a) * fr]);
        }
        draw3DRing(ring, p.pri, fr === 0.72 ? 1.5 : 1, fr === 0.72 ? 0.55 : 0.28);
      }

      // Spectrum ticks on platform
      const tickCount = 44;
      for (let i = 0; i < tickCount; i++) {
        const a = (i / tickCount) * Math.PI * 2 + tNow * 0.15;
        const bar =
          0.03 +
          (0.04 + lvl * 0.22) *
            Math.abs(Math.sin(i * 1.9 + tNow * 6));
        const p0 = project(Math.cos(a) * 0.74, floorY, Math.sin(a) * 0.74);
        const p1 = project(Math.cos(a) * 0.74, floorY + bar, Math.sin(a) * 0.74);
        ctx.strokeStyle = withAlpha(stateColor, 0.6 * boot);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.stroke();
      }

      // 2. Holographic central sphere inner glow
      const centerP = project(0, 0, 0);
      const sg = ctx.createRadialGradient(
        centerP.sx,
        centerP.sy,
        0,
        centerP.sx,
        centerP.sy,
        sphereR * R * 1.4
      );
      sg.addColorStop(0, withAlpha(stateColor, (0.38 + lvl * 0.35) * glow * boot));
      sg.addColorStop(0.45, withAlpha(p.pri, 0.14 * glow * boot));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(centerP.sx, centerP.sy, sphereR * R * 1.4, 0, Math.PI * 2);
      ctx.fill();

      // 3. Globe latitude lines
      for (const latDeg of [-58, -30, 0, 30, 58]) {
        const la = (latDeg * Math.PI) / 180;
        const rLat = Math.cos(la) * sphereR;
        const yLat = Math.sin(la) * sphereR;
        const ring: Array<[number, number, number]> = [];
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          ring.push([Math.cos(a) * rLat, yLat, Math.sin(a) * rLat]);
        }
        draw3DRing(ring, latDeg === 0 ? stateColor : p.pri, latDeg === 0 ? 1.4 : 0.9, latDeg === 0 ? 0.55 : 0.3);
      }

      // 4. Rotating globe longitude meridians
      for (let k = 0; k < 6; k++) {
        const lo = (k * Math.PI) / 6 + tNow * 0.4 * speedMult;
        const ring: Array<[number, number, number]> = [];
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const x0 = Math.cos(a) * sphereR;
          const y0 = Math.sin(a) * sphereR;
          ring.push(rotY(x0, y0, 0, lo));
        }
        draw3DRing(ring, p.pri, 0.95, 0.38);
      }

      // 5. Two counter-rotating tilted gyroscope rings
      const gyro1: Array<[number, number, number]> = [];
      const gyro2: Array<[number, number, number]> = [];
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const bx = Math.cos(a) * 0.7;
        const bz = Math.sin(a) * 0.7;
        let p1 = rotZ(bx, 0, bz, 0.65);
        p1 = rotY(p1[0], p1[1], p1[2], tNow * 0.72 * speedMult);
        p1 = rotX(p1[0], p1[1], p1[2], tNow * 0.28 * speedMult);
        gyro1.push(p1);

        const bx2 = Math.cos(a) * 0.84;
        const bz2 = Math.sin(a) * 0.84;
        let p2 = rotX(bx2, 0, bz2, -0.78);
        p2 = rotY(p2[0], p2[1], p2[2], -tNow * 0.5 * speedMult);
        gyro2.push(p2);
      }
      draw3DRing(gyro1, stateColor, 2.0, 0.85);
      draw3DRing(gyro2, p.white, 1.4, 0.6);

      // 6. Equatorial orbit ring with three glowing tracers
      const orbitRing: Array<[number, number, number]> = [];
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        orbitRing.push([Math.cos(a) * 0.98, 0, Math.sin(a) * 0.98]);
      }
      draw3DRing(orbitRing, p.pri, 1.0, 0.35);

      for (let k = 0; k < 3; k++) {
        const a = tNow * 0.95 * speedMult + (k * Math.PI * 2) / 3;
        const tp = project(Math.cos(a) * 0.98, 0, Math.sin(a) * 0.98);
        ctx.fillStyle = stateColor;
        ctx.shadowColor = stateColor;
        ctx.shadowBlur = 12 * glow;
        ctx.beginPath();
        ctx.arc(tp.sx, tp.sy, 3.8 * tp.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Label beneath platform
      const labelPos = project(0, floorY - 0.28, 0);
      ctx.textAlign = 'center';
      ctx.fillStyle = withAlpha(p.white, 0.9 * boot);
      ctx.font = `600 ${Math.max(13, Math.round(R * 0.11))}px "Barlow Condensed", sans-serif`;
      ctx.fillText(nameRef.current.toUpperCase(), labelPos.sx, labelPos.sy);
      ctx.fillStyle = withAlpha(stateColor, 0.85 * boot);
      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.fillText('REACTOR 3D', labelPos.sx, labelPos.sy + 16);
    };

    const drawHoloFace = (
      cx: number,
      cy: number,
      R: number,
      tNow: number,
      lvl: number,
      p: ReturnType<typeof derivePalette>,
      stateColor: string,
      glow: number,
      boot: number,
      eyeX: number,
      eyeY: number,
      blinkOpen: number
    ) => {
      const s = R * 0.85 * (0.8 + 0.2 * boot);
      const bobY = Math.sin(tNow * 1.4) * 4;
      const headCx = cx + eyeX * 8;
      const headCy = cy - s * 0.06 + bobY + eyeY * 5;

      // Backlit holographic aura
      const aura = ctx.createRadialGradient(headCx, headCy, s * 0.1, headCx, headCy, s * 1.25);
      aura.addColorStop(0, withAlpha(stateColor, (0.2 + lvl * 0.2) * glow));
      aura.addColorStop(0.55, withAlpha(p.pri, 0.07 * glow));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(headCx, headCy, s * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Wireframe contour rings (skull + jaw profile)
      ctx.strokeStyle = withAlpha(p.pri, 0.35 * boot);
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const ry = s * (0.94 - Math.abs(u - 0.38) * 0.18);
        const rx = s * (0.72 - u * 0.22);
        const yOff = (u - 0.45) * s * 0.55;
        ctx.beginPath();
        ctx.ellipse(headCx, headCy + yOff * 0.2, rx * 0.88, ry * 0.18, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Vertical meridian ribs across face contour
      ctx.strokeStyle = withAlpha(p.pri, 0.26 * boot);
      for (let k = -3; k <= 3; k++) {
        const xf = k / 3.4;
        ctx.beginPath();
        ctx.moveTo(headCx + xf * s * 0.24, headCy - s * 0.84);
        ctx.bezierCurveTo(
          headCx + xf * s * 0.72,
          headCy - s * 0.32,
          headCx + xf * s * 0.64,
          headCy + s * 0.38,
          headCx + xf * s * 0.22,
          headCy + s * 0.88
        );
        ctx.stroke();
      }

      // Outer cranial silhouette
      ctx.strokeStyle = withAlpha(stateColor, 0.72 * boot);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(headCx, headCy - s * 0.86);
      ctx.bezierCurveTo(
        headCx + s * 0.62,
        headCy - s * 0.84,
        headCx + s * 0.72,
        headCy - s * 0.12,
        headCx + s * 0.5,
        headCy + s * 0.44
      );
      ctx.quadraticCurveTo(headCx + s * 0.26, headCy + s * 0.84, headCx, headCy + s * 0.9);
      ctx.quadraticCurveTo(headCx - s * 0.26, headCy + s * 0.84, headCx - s * 0.5, headCy + s * 0.44);
      ctx.bezierCurveTo(
        headCx - s * 0.72,
        headCy - s * 0.12,
        headCx - s * 0.62,
        headCy - s * 0.84,
        headCx,
        headCy - s * 0.86
      );
      ctx.stroke();

      // Shoulders / neck rig lines
      ctx.strokeStyle = withAlpha(p.pri, 0.4 * boot);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(headCx - s * 0.22, headCy + s * 0.84);
      ctx.lineTo(headCx - s * 0.26, headCy + s * 1.05);
      ctx.lineTo(headCx - s * 0.72, headCy + s * 1.2);
      ctx.moveTo(headCx + s * 0.22, headCy + s * 0.84);
      ctx.lineTo(headCx + s * 0.26, headCy + s * 1.05);
      ctx.lineTo(headCx + s * 0.72, headCy + s * 1.2);
      ctx.stroke();

      // Expressive brow lines
      const browLift = voiceRef.current === 'thinking' ? -4 : voiceRef.current === 'speaking' ? -2 - lvl * 5 : 0;
      ctx.strokeStyle = withAlpha(p.white, 0.72 * boot);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(headCx - s * 0.36, headCy - s * 0.24 + browLift);
      ctx.lineTo(headCx - s * 0.11, headCy - s * 0.28 + browLift);
      ctx.moveTo(headCx + s * 0.11, headCy - s * 0.28 + browLift);
      ctx.lineTo(headCx + s * 0.36, headCy - s * 0.24 + browLift);
      ctx.stroke();

      // Luminous cursor-tracking eyes with natural blink
      const eyeYPos = headCy - s * 0.11;
      const eyeOffsets = [-s * 0.23, s * 0.23];
      for (const eo of eyeOffsets) {
        const ex = headCx + eo + eyeX * 4;
        const ey = eyeYPos + eyeY * 3;
        const eh = Math.max(1.5, s * 0.068 * blinkOpen);
        ctx.strokeStyle = stateColor;
        ctx.fillStyle = withAlpha(stateColor, 0.45 + 0.4 * blinkOpen);
        ctx.shadowColor = stateColor;
        ctx.shadowBlur = 12 * glow;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(ex, ey, s * 0.105, eh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Pupil highlight
        if (blinkOpen > 0.35) {
          ctx.fillStyle = p.white;
          ctx.beginPath();
          ctx.arc(ex + eyeX * 2.5, ey + eyeY * 1.5, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;

      // Subtle nose bridge line
      ctx.strokeStyle = withAlpha(p.pri, 0.5 * boot);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(headCx, headCy - s * 0.14);
      ctx.lineTo(headCx, headCy + s * 0.2);
      ctx.lineTo(headCx - s * 0.06, headCy + s * 0.23);
      ctx.moveTo(headCx, headCy + s * 0.2);
      ctx.lineTo(headCx + s * 0.06, headCy + s * 0.23);
      ctx.stroke();

      // Animated mouth / viseme waveform synced to speech amplitude
      const mouthY = headCy + s * 0.46;
      const mouthW = s * 0.3;
      const openAmp =
        voiceRef.current === 'speaking'
          ? Math.max(4, lvl * s * 0.16 + Math.abs(Math.sin(tNow * 14)) * s * 0.06)
          : voiceRef.current === 'listening'
            ? 2 + lvl * s * 0.08
            : 1.5;

      ctx.strokeStyle = stateColor;
      ctx.shadowColor = stateColor;
      ctx.shadowBlur = (8 + lvl * 12) * glow;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        const x = headCx - mouthW / 2 + u * mouthW;
        const env = Math.sin(u * Math.PI);
        const y = mouthY - Math.sin(u * Math.PI) * openAmp * 0.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, mouthY - env * openAmp * 0.45);
      }
      for (let i = 20; i >= 0; i--) {
        const u = i / 20;
        const x = headCx - mouthW / 2 + u * mouthW;
        const env = Math.sin(u * Math.PI);
        ctx.lineTo(x, mouthY + env * openAmp * 0.55);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Label
      ctx.textAlign = 'center';
      ctx.fillStyle = withAlpha(p.white, 0.9 * boot);
      ctx.font = `600 ${Math.max(13, Math.round(R * 0.11))}px "Barlow Condensed", sans-serif`;
      ctx.fillText(nameRef.current.toUpperCase(), headCx, cy + s * 1.18);
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const curLook = lookRef.current;
      const p = derivePalette(curLook.accent);
      const motionMult =
        curLook.motion === 'full' ? 1 : curLook.motion === 'calm' ? 0.35 : 0;
      const glowMult = Math.max(0.18, curLook.glow / 70);

      t += dt * motionMult;

      // Boot animation progression
      if (bootProgressRef.current < 1) {
        bootProgressRef.current = Math.min(1, bootProgressRef.current + dt * 1.45);
      }

      // Smooth audio level
      const vState = voiceRef.current;
      const targetLvl =
        vState === 'speaking'
          ? Math.max(audioRef.current, 0.32 + 0.28 * Math.abs(Math.sin(now * 0.011)))
          : audioRef.current;
      smoothLevel += (targetLvl - smoothLevel) * Math.min(1, dt * 12);

      // Blink timer for face mode
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkPhase = 1;
        blinkTimer = 2.6 + Math.random() * 3.8;
      }
      let blinkOpen = 1;
      if (blinkPhase > 0) {
        blinkPhase = Math.max(0, blinkPhase - dt * 6);
        blinkOpen = Math.abs(blinkPhase - 0.5) * 2;
      }

      // Smooth cursor parallax
      const cur = cursorRef.current;
      cur.x += (cur.tx - cur.x) * Math.min(1, dt * 6);
      cur.y += (cur.ty - cur.y) * Math.min(1, dt * 6);

      // Resize canvas cleanly to parent box
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : 400;
      const h = parent ? parent.clientHeight : 400;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const parX = curLook.parallax ? cur.x * 10 : 0;
      const parY = curLook.parallax ? cur.y * 8 : 0;
      const cx = w * 0.5 + parX;
      const cy = h * 0.48 + parY;
      const R = Math.min(w, h) * 0.42;

      const stateColor =
        vState === 'listening'
          ? p.green
          : vState === 'speaking'
            ? p.amb
            : p.pri;

      const easeBoot = 1 - Math.pow(1 - bootProgressRef.current, 3);

      if (curLook.centre === 'core') {
        drawReactor3D(cx, cy - R * 0.05, R, t, smoothLevel, p, stateColor, glowMult, easeBoot);
      } else if (curLook.centre === 'face') {
        drawHoloFace(
          cx,
          cy,
          R,
          t,
          smoothLevel,
          p,
          stateColor,
          glowMult,
          easeBoot,
          cur.x,
          cur.y,
          blinkOpen
        );
      } else {
        drawArcCore(w, h, cx, cy, R, t, smoothLevel, p, stateColor, glowMult, easeBoot);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
