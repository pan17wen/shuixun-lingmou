/* ============================================================
   前视成像声呐视图
   1200 kHz / 512 波束 / 120° 水平视场 / 10 Hz
   ============================================================ */

import { CFG, DEFECT_TYPES } from '../sim/engine.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const STOPS = [
  [0.0, [3, 14, 20]],
  [0.16, [10, 48, 58]],
  [0.34, [22, 104, 108]],
  [0.55, [58, 190, 178]],
  [0.74, [180, 236, 210]],
  [0.88, [255, 208, 128]],
  [1.0, [255, 250, 224]],
];

// 近距扩展显示（等效对数映射）：近距离占据更多像素
const RANGE_GAMMA = 1.8;
const rangeToNorm = (r, maxRange) => Math.pow(clamp(r / maxRange, 0, 1), 1 / RANGE_GAMMA);
const normToRange = (n, maxRange) => maxRange * Math.pow(n, RANGE_GAMMA);

function palette(v) {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [p0, c0] = STOPS[i - 1];
      const [p1, c1] = STOPS[i];
      const t = (v - p0) / (p1 - p0);
      return [
        c0[0] + (c1[0] - c0[0]) * t,
        c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t,
      ];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

export class SonarView {
  constructor(canvas, state) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.state = state;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.img = document.createElement('canvas');
    this.img.width = this.img.height = 400;
    this.ictx = this.img.getContext('2d');
    this.buf = this.ictx.createImageData(400, 400);
    this.accum = 0;
    this.time = 0;
    this.opts = { rings: true, targets: true, grid: true };
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height || r.width > 4000 || r.height > 4000) return;
    this.w = Math.round(r.width);
    this.h = Math.round(r.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.dirty = true;
  }

  _buildImage(s) {
    const size = 400;
    const data = this.buf.data;
    const apex = { x: size / 2, y: size - 6 };
    const R = size * 0.94;
    const maxRange = s.sonar.maxRange;
    const beams = s.sonar.beams;
    const distArr = s.sonar.dist;
    const reflArr = s.sonar.refl;
    const N = beams.length;
    const halfFov = CFG.sonar.fov / 2;
    const gain = s.sonar.gain / 55;
    const enh = s.sonar.enhance;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const dx = x - apex.x;
        const dy = apex.y - y;
        const r = Math.hypot(dx, dy);
        if (r > R || dy <= 0) {
          data[idx + 3] = 0;
          continue;
        }
        const ang = (Math.atan2(dx, dy) * 180) / Math.PI;
        if (Math.abs(ang) > halfFov) {
          data[idx + 3] = 0;
          continue;
        }
        const bi = clamp(Math.round(((ang / halfFov) + 1) * 0.5 * (N - 1)), 0, N - 1);
        const rn = r / R;
        const rM = normToRange(rn, maxRange);
        const d = distArr[bi];
        const refl = reflArr[bi];

        let v = 0;
        // 目标回波：按命中距离成弧
        if (d < maxRange * 0.985) {
          const dn = rangeToNorm(d, maxRange);
          const sigma = 0.008 + dn * 0.02;
          const diff = rn - dn;
          const echo = Math.exp(-(diff * diff) / (2 * sigma * sigma));
          v = echo * (0.45 + refl * 0.85) * gain;
          if (diff > 0 && diff < 0.12) v += 0.12 * Math.exp(-diff / 0.035) * refl * gain;
        }
        // 近场混响 + 水体噪声
        v += 0.05 * Math.exp(-rM / 1.1) * (0.35 + Math.random() * 0.9);
        v += Math.random() * 0.022;
        v *= enh ? 1 : 0.82;
        v = clamp(v, 0, 1);
        const [cr, cg, cb] = palette(v);
        data[idx] = cr;
        data[idx + 1] = cg;
        data[idx + 2] = cb;
        data[idx + 3] = 255;
      }
    }
    this.ictx.putImageData(this.buf, 0, 0);
    this.dirty = false;
  }

  render(state, dt) {
    if (!this.w || !this.h) this.resize();
    this.time += dt;
    this.accum += dt;
    if (this.accum > 0.1 || this.dirty) {
      this._buildImage(state);
      this.accum = 0;
    }

    const ctx = this.ctx;
    const W = this.w, H = this.h;
    const apex = { x: W / 2, y: H * 0.965 };
    const R = Math.min(W * 0.47, H * 0.9);
    const maxRange = state.sonar.maxRange;
    const s = state;

    ctx.clearRect(0, 0, W, H);

    // 背景
    const bg = ctx.createRadialGradient(apex.x, apex.y, 0, apex.x, apex.y, R * 1.25);
    bg.addColorStop(0, 'rgba(10, 44, 52, 0.7)');
    bg.addColorStop(1, 'rgba(2, 10, 16, 0.98)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 声呐扇面
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    const half = (CFG.sonar.fov / 2) * (Math.PI / 180);
    ctx.arc(apex.x, apex.y, R + 4, -Math.PI / 2 - half, -Math.PI / 2 + half);
    ctx.closePath();
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.96;
    ctx.drawImage(this.img, apex.x - R, apex.y - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
    ctx.restore();

    // 距离环
    if (this.opts.rings) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 230, 220, 0.18)';
      ctx.fillStyle = 'rgba(160, 220, 215, 0.55)';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.lineWidth = 1;
      const step = maxRange <= 6 ? 1 : maxRange <= 12 ? 2 : 5;
      for (let r = step; r <= maxRange; r += step) {
        const rp = rangeToNorm(r, maxRange) * R;
        ctx.beginPath();
        ctx.arc(apex.x, apex.y, rp, -Math.PI / 2 - half, -Math.PI / 2 + half);
        ctx.stroke();
        ctx.fillText(`${r}m`, apex.x + rp * 0.72 + 2, apex.y - rp * 0.72);
      }
      ctx.restore();
    }

    // 方位网格
    if (this.opts.grid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 230, 220, 0.1)';
      ctx.fillStyle = 'rgba(150, 210, 205, 0.5)';
      ctx.font = '9px "JetBrains Mono", monospace';
      for (let a = -60; a <= 60; a += 15) {
        const rad = ((a - 90) * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(apex.x, apex.y);
        ctx.lineTo(apex.x + Math.cos(rad) * R, apex.y + Math.sin(rad) * R);
        ctx.stroke();
        if (a % 30 === 0) {
          const lx = apex.x + Math.cos(rad) * (R + 12);
          const ly = apex.y + Math.sin(rad) * (R + 12);
          ctx.textAlign = 'center';
          ctx.fillText(`${a}°`, lx, ly);
          ctx.textAlign = 'left';
        }
      }
      ctx.restore();
    }

    // 扫描线
    const sweepA = -60 + ((this.time * 42) % 120);
    const sr = ((sweepA - 90) * Math.PI) / 180;
    const grd = ctx.createLinearGradient(apex.x, apex.y, apex.x + Math.cos(sr) * R, apex.y + Math.sin(sr) * R);
    grd.addColorStop(0, 'rgba(47, 227, 200, 0.5)');
    grd.addColorStop(1, 'rgba(47, 227, 200, 0)');
    ctx.strokeStyle = grd;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(apex.x + Math.cos(sr) * R, apex.y + Math.sin(sr) * R);
    ctx.stroke();

    // 目标标注（先画标记，再统一排布标签，避免重叠）
    if (this.opts.targets) {
      const jobs = [];
      for (const t of s.sonar.targets) {
        const a = ((t.bearing - 90) * Math.PI) / 180;
        const rp = rangeToNorm(t.range, maxRange) * R;
        const x = apex.x + Math.cos(a) * rp;
        const y = apex.y + Math.sin(a) * rp;
        const isDefect = t.kind === 'defect';
        const color = isDefect ? DEFECT_TYPES[t.type]?.color || '#2fe3c8' : '#ffb347';
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.1;
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        const b = 8;
        ctx.beginPath();
        ctx.moveTo(x - b, y - b / 2); ctx.lineTo(x - b, y - b); ctx.lineTo(x - b / 2, y - b);
        ctx.moveTo(x + b / 2, y - b); ctx.lineTo(x + b, y - b); ctx.lineTo(x + b, y - b / 2);
        ctx.moveTo(x + b, y + b / 2); ctx.lineTo(x + b, y + b); ctx.lineTo(x + b / 2, y + b);
        ctx.moveTo(x - b / 2, y + b); ctx.lineTo(x - b, y + b); ctx.lineTo(x - b, y + b / 2);
        ctx.stroke();
        ctx.restore();

        const label = isDefect
          ? `${DEFECT_TYPES[t.type].name} ${t.id} · ${t.range.toFixed(1)}m · ${(t.conf * 100).toFixed(0)}%`
          : `${t.label} · ${t.range.toFixed(1)}m`;
        jobs.push({ x, y, label, color });
      }

      ctx.font = '9px "JetBrains Mono", monospace';
      const placed = [];
      for (const job of jobs) {
        const tw = ctx.measureText(job.label).width;
        let lx = clamp(job.x + 12, 4, W - tw - 10);
        let ly = job.y - 12;
        let guard = 0;
        while (placed.some((p) => Math.abs(p.x - lx) < tw + 10 && Math.abs(p.y - ly) < 14) && guard < 8) {
          ly -= 15;
          lx = clamp(lx + 8, 4, W - tw - 10);
          guard += 1;
        }
        placed.push({ x: lx, y: ly });
        ctx.fillStyle = 'rgba(3, 18, 22, 0.85)';
        ctx.fillRect(lx - 3, ly - 9, tw + 6, 13);
        ctx.fillStyle = job.color;
        ctx.fillText(job.label, lx, ly + 1);
        ctx.strokeStyle = `${job.color}55`;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(job.x, job.y);
        ctx.lineTo(lx, ly - 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 本机图标
    ctx.save();
    ctx.translate(apex.x, apex.y);
    ctx.fillStyle = 'rgba(47, 227, 200, 0.9)';
    ctx.shadowColor = '#2fe3c8';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 角度刻度
    ctx.fillStyle = 'rgba(140, 200, 200, 0.5)';
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`FOV ${CFG.sonar.fov}° · ${CFG.sonar.beams} beams · ${CFG.sonar.rate} Hz`, 10, 16);
    ctx.textAlign = 'right';
    ctx.fillText(`量程 ${maxRange} m · 近距扩展 · ${CFG.sonar.resMm} mm`, W - 10, 16);
    ctx.textAlign = 'left';
  }
}
