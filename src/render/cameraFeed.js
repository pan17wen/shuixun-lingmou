/* ============================================================
   水下实时镜头渲染：浑浊水体、悬浮颗粒、补光光束、结构面缺陷
   支持 DIVE 增强前后对比与检测框叠加
   ============================================================ */

import { CFG, DEFECT_TYPES } from '../sim/engine.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function seeded(seed) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class CameraFeed {
  constructor(canvas, defects) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.defects = defects;
    this.w = 0;
    this.h = 0;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.wall = document.createElement('canvas');
    this.wctx = this.wall.getContext('2d');
    this.noise = this._makeNoise();
    this.particles = Array.from({ length: 90 }, () => ({
      x: Math.random(), y: Math.random(),
      z: 0.3 + Math.random() * 0.7,
      r: 0.5 + Math.random() * 2.2,
      vy: 0.004 + Math.random() * 0.014,
      vx: (Math.random() - 0.5) * 0.006,
      ph: Math.random() * TAU,
    }));
    this.bubbles = Array.from({ length: 16 }, () => ({
      x: Math.random(), y: Math.random(),
      r: 1.5 + Math.random() * 4.5,
      vy: 0.03 + Math.random() * 0.05,
      ph: Math.random() * TAU,
    }));
    this.pattern = null;
    this.time = 0;
    this.opts = { overlay: true, scale: '1.0' };
    this._bounds = new Map();
    this.resize();
  }

  _makeNoise() {
    const c = document.createElement('canvas');
    c.width = c.height = 220;
    const g = c.getContext('2d');
    const img = g.createImageData(220, 220);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 90 + Math.random() * 90;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.width > 4000 || rect.height > 4000) return;
    this.w = Math.round(rect.width);
    this.h = Math.round(rect.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.wall.width = this.canvas.width;
    this.wall.height = this.canvas.height;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.wctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.pattern = this.wctx.createPattern(this.noise, 'repeat');
  }

  view(state) {
    const dist = Math.max(0.65, state.env.wallDist);
    const fov = (CFG.camera.fov * Math.PI) / 180 * 0.92;
    const w = (2 * dist * Math.tan(fov / 2)) / state.camera.zoom;
    return { w, h: (w * this.h) / this.w, pxm: this.w / w };
  }

  render(state, dt) {
    if (!this.w || !this.h) this.resize();
    this.time += dt;
    const ctx = this.ctx;
    const W = this.w, H = this.h;
    const view = this.view(state);
    const pxm = view.pxm;
    const enh = state.camera.enhance;
    const ntu = state.water.ntu;

    // 相机抖动（水流扰动）
    const shake = 0.4 + state.water.current * 3.2;
    const sx = Math.sin(this.time * 1.7) * shake + Math.sin(this.time * 0.31) * 1.2;
    const sy = Math.cos(this.time * 1.3) * shake * 0.6 + Math.sin(this.time * 0.23) * 0.9;

    this._drawWall(state, view, enh);

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2 + sx, H / 2 + sy);
    ctx.rotate((state.pose.roll * Math.PI) / 180 * 0.55);
    ctx.translate(-W / 2, -H / 2);

    // 原始信号：低对比、蓝绿偏色、雾化
    ctx.filter = enh
      ? 'contrast(1.26) saturate(1.34) brightness(1.05)'
      : `saturate(0.42) contrast(0.78) brightness(0.86) blur(${clamp(ntu / 60, 0.4, 2.2)}px)`;
    ctx.drawImage(this.wall, 0, 0, W, H);
    ctx.filter = 'none';

    // 水体吸收与后向散射
    this._drawWater(state, W, H, enh, ntu);

    ctx.restore();

    // 悬浮颗粒与气泡（不随相机姿态旋转）
    this._drawParticles(state, W, H, enh ? 0.9 : 0.55);

    // 检测叠加
    this._bounds.clear();
    if (this.opts.overlay) this._drawDetections(state, view, W, H);

    // 画面级细节
    ctx.save();
    ctx.globalAlpha = enh ? 0.055 : 0.11;
    ctx.globalCompositeOperation = 'overlay';
    const pat = ctx.createPattern(this.noise, 'repeat');
    if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
    ctx.restore();

    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0, 4, 8, 0.6)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    this._drawHud(state, enh, W, H);
  }

  /* 墙体图层：混凝土、施工缝、拉杆孔、闸门主梁、缺陷 */
  _drawWall(state, view, enh) {
    const g = this.wctx;
    const W = this.w, H = this.h;
    const pxm = view.pxm;
    const p = state.pose;
    const cx = W / 2, cy = H / 2;

    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    const base = g.createLinearGradient(0, 0, 0, H);
    if (enh) {
      base.addColorStop(0, '#a2a79a');
      base.addColorStop(0.55, '#8d948a');
      base.addColorStop(1, '#767e74');
    } else {
      base.addColorStop(0, '#5b6f6a');
      base.addColorStop(0.6, '#4d625f');
      base.addColorStop(1, '#3d5150');
    }
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    // 混凝土骨料纹理（随位置平移产生视差）
    const ox = -((p.x * pxm) % 220);
    const oy = -((p.depth * pxm) % 220);
    g.save();
    g.globalAlpha = enh ? 0.24 : 0.12;
    g.translate(ox, oy);
    if (this.pattern) {
      g.fillStyle = this.pattern;
      g.fillRect(0, 0, W - ox, H - oy);
    }
    g.restore();

    // 污渍斑块
    const rnd = seeded(20261217);
    for (let i = 0; i < 26; i++) {
      const bx = rnd() * W, by = rnd() * H;
      const r = (30 + rnd() * 130) * (pxm / 380);
      const grd = g.createRadialGradient(bx, by, 0, bx, by, r);
      grd.addColorStop(0, `rgba(24, 32, 30, ${0.06 + rnd() * 0.1})`);
      grd.addColorStop(1, 'rgba(24, 32, 30, 0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(bx, by, r, 0, TAU);
      g.fill();
    }

    const toScreen = (wx, wz) => ({
      x: cx + (wx - p.x) * pxm,
      y: cy + (wz - p.depth) * pxm,
    });

    // 水平施工缝：每 1.2 m
    g.strokeStyle = 'rgba(28, 34, 32, 0.4)';
    g.lineWidth = 1.6;
    const z0 = Math.floor((p.depth - view.h) / 1.2) * 1.2;
    for (let z = z0; z < p.depth + view.h; z += 1.2) {
      const y = toScreen(0, z).y;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
      g.strokeStyle = 'rgba(210, 216, 206, 0.07)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, y + 2);
      g.lineTo(W, y + 2);
      g.stroke();
      g.strokeStyle = 'rgba(28, 34, 32, 0.4)';
      g.lineWidth = 1.6;
    }

    // 竖向主梁（门叶主梁，每 4 m 一道）
    const x0 = Math.floor((p.x - view.w) / 4) * 4;
    for (let x = x0; x < p.x + view.w; x += 4) {
      const s = toScreen(x, 0);
      const wRib = 0.2 * pxm;
      const grd = g.createLinearGradient(s.x - wRib, 0, s.x + wRib, 0);
      grd.addColorStop(0, 'rgba(16, 22, 20, 0.42)');
      grd.addColorStop(0.45, 'rgba(176, 184, 172, 0.18)');
      grd.addColorStop(0.55, 'rgba(176, 184, 172, 0.18)');
      grd.addColorStop(1, 'rgba(16, 22, 20, 0.46)');
      g.fillStyle = grd;
      g.fillRect(s.x - wRib, 0, wRib * 2, H);
      g.strokeStyle = 'rgba(210, 216, 206, 0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(s.x - wRib, 0); g.lineTo(s.x - wRib, H);
      g.moveTo(s.x + wRib, 0); g.lineTo(s.x + wRib, H);
      g.stroke();
    }

    // 拉杆孔阵列（1.5 m 间距）
    const tx = Math.floor((p.x - view.w) / 1.5) * 1.5;
    const tz = Math.floor((p.depth - view.h) / 1.5) * 1.5;
    for (let x = tx; x < p.x + view.w; x += 1.5) {
      for (let z = tz; z < p.depth + view.h; z += 1.5) {
        const s = toScreen(x, z);
        if (s.x < -40 || s.x > W + 40 || s.y < -40 || s.y > H + 40) continue;
        const r = 0.03 * pxm;
        const grd = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 1.5);
        grd.addColorStop(0, 'rgba(16, 20, 18, 0.6)');
        grd.addColorStop(0.55, 'rgba(30, 36, 32, 0.28)');
        grd.addColorStop(1, 'rgba(30, 36, 32, 0)');
        g.fillStyle = grd;
        g.beginPath();
        g.arc(s.x, s.y, r * 1.5, 0, TAU);
        g.fill();
      }
    }

    // 竖向水渍
    for (let wx = Math.floor((p.x - view.w) / 0.9) * 0.9; wx < p.x + view.w; wx += 0.9) {
      const rr = seeded(hash(`s${wx.toFixed(1)}`));
      if (rr() > 0.55) continue;
      const top = p.depth - view.h / 2 + rr() * view.h;
      const len = (0.3 + rr() * 0.9) * pxm;
      const sx = toScreen(wx, top).x;
      const sy = toScreen(wx, top).y;
      const wid = (0.03 + rr() * 0.07) * pxm;
      const grd = g.createLinearGradient(sx, sy, sx, sy + len);
      grd.addColorStop(0, 'rgba(28, 44, 36, 0.18)');
      grd.addColorStop(1, 'rgba(28, 44, 36, 0)');
      g.fillStyle = grd;
      g.fillRect(sx - wid / 2, sy, wid, len);
    }

    // 施工期细裂缝与气孔（装饰纹理）
    const cell = 1.6;
    const gx0 = Math.floor((p.x - view.w) / cell) * cell;
    const gz0 = Math.floor((p.depth - view.h) / cell) * cell;
    for (let wx = gx0; wx < p.x + view.w; wx += cell) {
      for (let wz = gz0; wz < p.depth + view.h; wz += cell) {
        const rr = seeded(hash(`c${wx.toFixed(1)}_${wz.toFixed(1)}`));
        const s0 = toScreen(wx + rr() * cell, wz + rr() * cell);
        if (rr() > 0.42) {
          const len = (0.1 + rr() * 0.42) * pxm;
          const ang = rr() * Math.PI;
          g.strokeStyle = `rgba(26, 30, 26, ${0.16 + rr() * 0.2})`;
          g.lineWidth = 0.9;
          g.beginPath();
          g.moveTo(s0.x, s0.y);
          g.lineTo(s0.x + Math.cos(ang) * len, s0.y + Math.sin(ang) * len * 0.6);
          g.stroke();
        }
        for (let k = 0; k < 3; k++) {
          const pr = (0.005 + rr() * 0.011) * pxm;
          g.fillStyle = `rgba(18, 22, 18, ${0.1 + rr() * 0.18})`;
          g.beginPath();
          g.arc(s0.x + rr() * cell * pxm * 0.6, s0.y + rr() * cell * pxm * 0.6, pr, 0, TAU);
          g.fill();
        }
      }
    }

    // 生物附着（下部更多）
    g.save();
    const bio = g.createLinearGradient(0, H * 0.45, 0, H);
    bio.addColorStop(0, 'rgba(48, 74, 52, 0)');
    bio.addColorStop(1, `rgba(48, 78, 54, ${enh ? 0.22 : 0.16})`);
    g.fillStyle = bio;
    g.fillRect(0, 0, W, H);
    g.restore();

    // 缺陷
    for (const d of this.defects) {
      const s = toScreen(d.x, d.z);
      if (s.x < -320 || s.x > W + 320 || s.y < -260 || s.y > H + 260) continue;
      if (d.type === 'crack') this._crack(g, s, d, pxm);
      else if (d.type === 'corrosion') this._corrosion(g, s, d, pxm);
      else this._spall(g, s, d, pxm);
    }

    // 水体折光条纹
    g.save();
    g.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 7; i++) {
      const y = ((this.time * 12 + i * H / 7) % H);
      const grd = g.createLinearGradient(0, y - 26, 0, y + 26);
      grd.addColorStop(0, 'rgba(180, 255, 245, 0)');
      grd.addColorStop(0.5, `rgba(180, 255, 245, ${0.03 + 0.02 * Math.sin(this.time + i)})`);
      grd.addColorStop(1, 'rgba(180, 255, 245, 0)');
      g.fillStyle = grd;
      g.fillRect(0, y - 26, W, 52);
    }
    g.restore();
    g.restore();
  }

  _crack(g, s, d, pxm) {
    const rnd = seeded(hash(d.id));
    const len = d.len * pxm;
    const ang = d.angle;
    const pts = [{ x: 0, y: 0 }];
    const segs = 14;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const jitter = (rnd() - 0.5) * len * 0.16;
      pts.push({
        x: Math.cos(ang) * len * t - Math.sin(ang) * jitter,
        y: Math.sin(ang) * len * t + Math.cos(ang) * jitter,
      });
    }
    const wpx = clamp(d.width * 2.4, 1.2, 4.5);
    g.save();
    g.translate(s.x, s.y);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // 裂缝阴影
    g.strokeStyle = 'rgba(14, 18, 16, 0.55)';
    g.lineWidth = wpx + 2.4;
    g.beginPath();
    pts.forEach((pt, i) => (i ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y)));
    g.stroke();
    // 裂缝主体
    g.strokeStyle = 'rgba(22, 26, 22, 0.95)';
    g.lineWidth = wpx;
    g.beginPath();
    pts.forEach((pt, i) => (i ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y)));
    g.stroke();
    // 边缘反光
    g.strokeStyle = 'rgba(198, 206, 196, 0.4)';
    g.lineWidth = Math.max(0.6, wpx * 0.35);
    g.beginPath();
    pts.forEach((pt, i) => (i ? g.lineTo(pt.x + 1, pt.y + wpx * 0.6) : g.moveTo(pt.x, pt.y)));
    g.stroke();
    // 分叉
    for (let b = 0; b < 3; b++) {
      const p0 = pts[2 + Math.floor(rnd() * (pts.length - 4))];
      const bl = len * (0.12 + rnd() * 0.2);
      const ba = ang + (rnd() - 0.5) * 2.2;
      g.strokeStyle = 'rgba(24, 28, 24, 0.8)';
      g.lineWidth = Math.max(0.8, wpx * 0.6);
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p0.x + Math.cos(ba) * bl, p0.y + Math.sin(ba) * bl);
      g.stroke();
    }
    g.restore();
  }

  _corrosion(g, s, d, pxm) {
    const r = d.r * pxm;
    const rnd = seeded(hash(d.id));
    g.save();
    g.translate(s.x, s.y);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, r);
    grd.addColorStop(0, 'rgba(138, 78, 30, 0.94)');
    grd.addColorStop(0.4, 'rgba(118, 64, 24, 0.78)');
    grd.addColorStop(0.75, 'rgba(92, 52, 22, 0.4)');
    grd.addColorStop(1, 'rgba(92, 52, 22, 0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    for (let i = 0; i < 10; i++) {
      const a = rnd() * TAU;
      const rr = r * rnd() * 0.8;
      const br = r * (0.1 + rnd() * 0.26);
      const bg = g.createRadialGradient(Math.cos(a) * rr, Math.sin(a) * rr, 0, Math.cos(a) * rr, Math.sin(a) * rr, br);
      bg.addColorStop(0, 'rgba(78, 40, 12, 0.6)');
      bg.addColorStop(0.7, 'rgba(152, 88, 34, 0.22)');
      bg.addColorStop(1, 'rgba(78, 40, 12, 0)');
      g.fillStyle = bg;
      g.beginPath();
      g.arc(Math.cos(a) * rr, Math.sin(a) * rr, br, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  _spall(g, s, d, pxm) {
    const r = d.r * pxm;
    const rnd = seeded(hash(d.id));
    g.save();
    g.translate(s.x, s.y);
    g.beginPath();
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const rr = r * (0.72 + rnd() * 0.45);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    const grd = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r);
    grd.addColorStop(0, 'rgba(52, 50, 44, 0.95)');
    grd.addColorStop(0.7, 'rgba(38, 38, 34, 0.92)');
    grd.addColorStop(1, 'rgba(58, 58, 50, 0.9)');
    g.fillStyle = grd;
    g.fill();
    g.strokeStyle = 'rgba(196, 200, 188, 0.5)';
    g.lineWidth = 1.6;
    g.stroke();
    g.strokeStyle = 'rgba(18, 20, 18, 0.6)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, r * 0.66, 0, TAU);
    g.stroke();
    g.restore();
  }

  /* 水体光学效应 */
  _drawWater(state, W, H, enh, ntu) {
    const ctx = this.ctx;
    const murk = clamp((ntu - 4) / 62, 0.06, 0.92);

    // 蓝绿衰减
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, `rgba(16, 92, 108, ${(enh ? 0.05 : 0.3) + murk * 0.08})`);
    veil.addColorStop(0.5, `rgba(8, 64, 84, ${(enh ? 0.07 : 0.36) + murk * 0.12})`);
    veil.addColorStop(1, `rgba(4, 32, 46, ${(enh ? 0.13 : 0.5) + murk * 0.1})`);
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);

    // 后向散射雾
    const fog = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, Math.max(W, H) * 0.72);
    fog.addColorStop(0, `rgba(120, 200, 205, ${murk * (enh ? 0.015 : 0.07)})`);
    fog.addColorStop(1, `rgba(20, 70, 80, ${murk * (enh ? 0.06 : 0.22)})`);
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, H);

    // 补光光束
    const lights = state.camera.lights / 100;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      const x = W * (0.22 + i * 0.28) + Math.sin(this.time * 0.2 + i) * W * 0.03;
      const grd = ctx.createRadialGradient(x, -H * 0.2, 0, x, -H * 0.2, H * (0.9 + i * 0.1));
      grd.addColorStop(0, `rgba(210, 250, 250, ${0.16 * lights})`);
      grd.addColorStop(0.4, `rgba(140, 220, 230, ${0.05 * lights})`);
      grd.addColorStop(1, 'rgba(90, 180, 200, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(x - W * 0.055, 0);
      ctx.lineTo(x + W * 0.055, 0);
      ctx.lineTo(x + W * 0.2, H);
      ctx.lineTo(x - W * 0.2, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 距离衰减：越浑越暗
    const dark = clamp(0.16 + murk * 0.34 - lights * 0.09, 0.04, 0.6);
    ctx.fillStyle = `rgba(2, 14, 22, ${enh ? dark * 0.22 : dark})`;
    ctx.fillRect(0, 0, W, H);
  }

  _drawParticles(state, W, H, alpha) {
    const ctx = this.ctx;
    const lights = state.camera.lights / 100;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const p of this.particles) {
      p.y += p.vy * (0.5 + p.z);
      p.x += p.vx + Math.sin(this.time * 0.6 + p.ph) * 0.0004;
      if (p.y > 1.04) { p.y = -0.04; p.x = Math.random(); }
      if (p.x > 1.04) p.x = -0.04;
      if (p.x < -0.04) p.x = 1.04;
      const bx = p.x * W;
      const by = p.y * H;
      const r = p.r * p.z * (1 + 0.3 * Math.sin(this.time * 1.4 + p.ph));
      ctx.fillStyle = `rgba(206, 248, 244, ${(0.07 + p.z * 0.16) * alpha * (0.4 + lights)})`;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 气泡
    ctx.save();
    for (const b of this.bubbles) {
      b.y -= b.vy;
      b.x += Math.sin(this.time * 1.6 + b.ph) * 0.0009;
      if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); }
      const bx = b.x * W, by = b.y * H;
      ctx.strokeStyle = `rgba(220, 255, 252, ${0.16 + lights * 0.2})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(230, 255, 252, ${0.05 + lights * 0.08})`;
      ctx.beginPath();
      ctx.arc(bx - b.r * 0.3, by - b.r * 0.3, b.r * 0.32, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /* 缺陷检测叠加 */
  _drawDetections(state, view, W, H) {
    const ctx = this.ctx;
    const p = state.pose;
    const pxm = view.pxm;
    const cx = W / 2, cy = H / 2;

    for (const d of state.detections) {
      const sx = cx + (d.x - p.x) * pxm;
      const sy = cy + (d.z - p.depth) * pxm;
      const sizeM = d.type === 'crack' ? Math.max(d.len, 0.35) : d.r * 2;
      const bw = Math.max(46, sizeM * pxm + 18);
      const bh = Math.max(30, (d.type === 'crack' ? 0.16 : d.r * 1.7) * pxm + 14);
      if (sx < -bw || sx > W + bw || sy < -bh || sy > H + bh) continue;
      const type = DEFECT_TYPES[d.type];
      const x = sx - bw / 2, y = sy - bh / 2;

      ctx.strokeStyle = type.color;
      ctx.lineWidth = 1.2;
      ctx.shadowColor = type.color;
      ctx.shadowBlur = 8;
      const arm = Math.min(12, bw * 0.28);
      ctx.beginPath();
      // 四角括号
      ctx.moveTo(x, y + arm); ctx.lineTo(x, y); ctx.lineTo(x + arm, y);
      ctx.moveTo(x + bw - arm, y); ctx.lineTo(x + bw, y); ctx.lineTo(x + bw, y + arm);
      ctx.moveTo(x + bw, y + bh - arm); ctx.lineTo(x + bw, y + bh); ctx.lineTo(x + bw - arm, y + bh);
      ctx.moveTo(x + arm, y + bh); ctx.lineTo(x, y + bh); ctx.lineTo(x, y + bh - arm);
      ctx.stroke();
      ctx.shadowBlur = 0;

      const label = `${type.name} ${d.id}  ${(d.conf * 100).toFixed(0)}%`;
      ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = type.color;
      ctx.fillRect(x, y - 15, tw, 14);
      ctx.fillStyle = '#031a18';
      ctx.fillText(label, x + 5, y - 4.5);

      // 尺寸标注
      if (d.type === 'crack') {
        ctx.strokeStyle = 'rgba(47, 227, 200, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + bh + 6);
        ctx.lineTo(x + bw - 4, y + bh + 6);
        ctx.stroke();
        ctx.fillStyle = 'rgba(200, 250, 244, 0.9)';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(`${(d.len * 1000).toFixed(0)} mm / w${d.width}`, x + 4, y + bh + 18);
      }
    }
  }

  _drawHud(state, enh, W, H) {
    const ctx = this.ctx;
    // 准星
    ctx.save();
    ctx.strokeStyle = 'rgba(190, 245, 240, 0.32)';
    ctx.lineWidth = 1;
    const cx = W / 2, cy = H / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy); ctx.lineTo(cx - 6, cy);
    ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 18, cy);
    ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy - 5);
    ctx.moveTo(cx, cy + 5); ctx.lineTo(cx, cy + 14);
    ctx.stroke();

    // 人工地平线（姿态）
    ctx.translate(cx, cy + 70);
    ctx.rotate((state.pose.roll * Math.PI) / 180);
    ctx.strokeStyle = 'rgba(47, 227, 200, 0.3)';
    ctx.beginPath();
    ctx.moveTo(-90, 0); ctx.lineTo(-30, 0);
    ctx.moveTo(30, 0); ctx.lineTo(90, 0);
    ctx.stroke();
    ctx.restore();

    // 增强标识
    if (enh) {
      ctx.save();
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(47, 227, 200, 0.85)';
      ctx.fillText('DIVE 增强 · ON', 12, H - 58);
      ctx.restore();
    }

    // 扫描线
    const y = ((this.time * 90) % (H * 0.9)) + H * 0.05;
    const grd = ctx.createLinearGradient(0, y - 30, 0, y + 6);
    grd.addColorStop(0, 'rgba(47, 227, 200, 0)');
    grd.addColorStop(1, 'rgba(47, 227, 200, 0.16)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, y - 30, W, 36);
  }
}
