/* ============================================================
   SLAM 建图与定位视图：稀疏特征图 + 稠密占据栅格 + 航迹
   ============================================================ */

import { WORLD, DEFECT_TYPES } from '../sim/engine.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const BOUNDS = { minX: -26, maxX: 26, minY: 5.2, maxY: 15.4 };

export class MapView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.occ = [];
    this.features = [];
    this.accum = 0;
    this.time = 0;
    this.opts = { occupancy: true, features: true, coverage: true, trajectory: true };
    this._seedFeatures();
    this.resize();
  }

  _seedFeatures() {
    let s = 991;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 420; i++) {
      const x = -24 + rnd() * 48;
      const y = WORLD.WALL_Y - rnd() * 1.4;
      this.features.push({ x, y, w: 0.4 + rnd() * 0.6 });
    }
    for (let i = 0; i < 90; i++) {
      const x = -20 + rnd() * 40;
      const y = 2.6 + rnd() * 8;
      this.features.push({ x, y, w: 0.3 + rnd() * 0.4 });
    }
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
    const pad = 34;
    this.scale = Math.min((this.w - pad * 2) / (BOUNDS.maxX - BOUNDS.minX), (this.h - pad * 2) / (BOUNDS.maxY - BOUNDS.minY));
    this.ox = (this.w - (BOUNDS.maxX - BOUNDS.minX) * this.scale) / 2;
    this.oy = (this.h - (BOUNDS.maxY - BOUNDS.minY) * this.scale) / 2;
  }

  toScreen(x, y) {
    return {
      x: this.ox + (x - BOUNDS.minX) * this.scale,
      y: this.oy + (BOUNDS.maxY - y) * this.scale,
    };
  }

  _accumulate(state) {
    const beams = state.sonar.beams;
    const dist = state.sonar.dist;
    const N = beams.length;
    const p = state.pose;
    const maxR = state.sonar.maxRange;
    const half = 60 * (Math.PI / 180);
    for (let i = 0; i < N; i += 6) {
      const v = beams[i];
      const d = dist[i];
      if (v < 0.2 || d >= maxR * 0.98) continue;
      const a = ((i / (N - 1)) * 2 - 1) * half;
      const ang = (p.yaw * Math.PI) / 180 + a;
      this.occ.push({ x: p.x + Math.cos(ang) * (d + (Math.random() - 0.5) * 0.12), y: p.y + Math.sin(ang) * (d + (Math.random() - 0.5) * 0.12), v });
    }
    if (this.occ.length > 5200) this.occ.splice(0, this.occ.length - 5200);
  }

  render(state, dt) {
    if (!this.w || !this.h) this.resize();
    this.time += dt;
    this.accum += dt;
    if (this.accum > 0.2) {
      this.accum = 0;
      this._accumulate(state);
    }
    const ctx = this.ctx;
    const W = this.w, H = this.h;

    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(6, 26, 34, 0.85)');
    bg.addColorStop(1, 'rgba(3, 12, 18, 0.95)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 栅格
    ctx.save();
    ctx.strokeStyle = 'rgba(74, 214, 204, 0.07)';
    ctx.lineWidth = 1;
    for (let x = -26; x <= 26; x += 2) {
      const p = this.toScreen(x, BOUNDS.minY);
      ctx.beginPath();
      ctx.moveTo(p.x, 0);
      ctx.lineTo(p.x, H);
      ctx.stroke();
    }
    for (let y = 4; y <= 24; y += 2) {
      const p = this.toScreen(0, y);
      ctx.beginPath();
      ctx.moveTo(0, p.y);
      ctx.lineTo(W, p.y);
      ctx.stroke();
    }
    // 坐标标注
    ctx.fillStyle = 'rgba(120, 180, 180, 0.4)';
    ctx.font = '9px "JetBrains Mono", monospace';
    for (let x = -20; x <= 20; x += 10) {
      const p = this.toScreen(x, BOUNDS.minY);
      ctx.fillText(`${x} m`, p.x + 3, H - 6);
    }
    ctx.restore();

    // 覆盖带
    if (this.opts.coverage && state.slam.traj.length > 1) {
      const traj = state.slam.traj;
      ctx.save();
      ctx.strokeStyle = 'rgba(47, 227, 200, 0.09)';
      ctx.lineWidth = 1.15 * this.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      traj.forEach((t, i) => {
        const p = this.toScreen(t.x, t.y);
        i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 占据栅格（声呐点云累积）
    if (this.opts.occupancy) {
      ctx.save();
      for (const o of this.occ) {
        const p = this.toScreen(o.x, o.y);
        if (p.x < -4 || p.x > W + 4 || p.y < -4 || p.y > H + 4) continue;
        const a = 0.18 + o.v * 0.5;
        ctx.fillStyle = o.v > 0.6 ? `rgba(120, 240, 216, ${a})` : `rgba(72, 168, 178, ${a})`;
        ctx.fillRect(p.x - 0.9, p.y - 0.9, 1.8, 1.8);
      }
      ctx.restore();
    }

    // 静态结构：闸门面板
    const wallTop = this.toScreen(BOUNDS.minX, WORLD.WALL_Y);
    const wallBot = this.toScreen(BOUNDS.maxX, WORLD.WALL_Y - 0.55);
    ctx.save();
    const wg = ctx.createLinearGradient(0, wallTop.y, 0, wallBot.y);
    wg.addColorStop(0, 'rgba(47, 227, 200, 0.3)');
    wg.addColorStop(1, 'rgba(47, 227, 200, 0.06)');
    ctx.fillStyle = wg;
    ctx.fillRect(wallTop.x, wallTop.y, wallBot.x - wallTop.x, wallBot.y - wallTop.y);
    ctx.strokeStyle = 'rgba(47, 227, 200, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(wallTop.x, wallTop.y);
    ctx.lineTo(wallBot.x, wallTop.y);
    ctx.stroke();
    // 主梁
    ctx.strokeStyle = 'rgba(47, 227, 200, 0.18)';
    ctx.lineWidth = 1;
    for (let x = -20; x <= 20; x += 4) {
      const p0 = this.toScreen(x, WORLD.WALL_Y);
      const p1 = this.toScreen(x, WORLD.WALL_Y - 0.55);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(160, 235, 228, 0.7)';
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillText('闸门面板 / 检修面', wallTop.x + 6, wallTop.y - 6);
    ctx.restore();

    // 障碍物
    for (const o of WORLD.OBSTACLES) {
      if (o.kind !== 'circle') continue;
      const c = this.toScreen(o.x, o.y);
      const r = o.r * this.scale;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 179, 71, 0.45)';
      ctx.fillStyle = 'rgba(255, 179, 71, 0.1)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 179, 71, 0.2)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 稀疏特征
    if (this.opts.features) {
      ctx.save();
      for (const f of this.features) {
        const p = this.toScreen(f.x, f.y);
        ctx.fillStyle = `rgba(88, 198, 255, ${0.22 + f.w * 0.4})`;
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
      ctx.restore();
    }

    // 航迹
    if (this.opts.trajectory && state.slam.traj.length > 1) {
      const traj = state.slam.traj;
      ctx.save();
      ctx.lineJoin = 'round';
      for (let i = 1; i < traj.length; i++) {
        const a = this.toScreen(traj[i - 1].x, traj[i - 1].y);
        const b = this.toScreen(traj[i].x, traj[i].y);
        const age = i / traj.length;
        ctx.strokeStyle = `rgba(47, 227, 200, ${0.15 + age * 0.75})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      const start = this.toScreen(traj[0].x, traj[0].y);
      ctx.strokeStyle = 'rgba(69, 227, 155, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(start.x, start.y, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(69, 227, 155, 0.85)';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('START', start.x + 7, start.y + 3);

      // 回环标记
      const loops = Math.min(state.slam.loopClosures, 6);
      for (let i = 0; i < loops; i++) {
        const t = traj[Math.min(traj.length - 1, Math.floor((i + 1) * traj.length / (loops + 1)))];
        const p = this.toScreen(t.x, t.y);
        ctx.strokeStyle = 'rgba(88, 198, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + Math.sin(this.time * 3 + i) * 1.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(88, 198, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 已发现缺陷
    for (const d of state.defects) {
      const p = this.toScreen(d.x, WORLD.WALL_Y - 0.25);
      const color = DEFECT_TYPES[d.type].color;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(p.x - 3.5, p.y - 3.5); ctx.lineTo(p.x + 3.5, p.y + 3.5);
      ctx.moveTo(p.x + 3.5, p.y - 3.5); ctx.lineTo(p.x - 3.5, p.y + 3.5);
      ctx.stroke();
      ctx.restore();
    }

    // 本机 + 声呐扇区
    const rp = this.toScreen(state.pose.x, state.pose.y);
    const rad = (state.pose.yaw * Math.PI) / 180;
    ctx.save();
    ctx.translate(rp.x, rp.y);
    const fanR = 6.5 * this.scale;
    const half = (60 * Math.PI) / 180;
    const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, fanR);
    fg.addColorStop(0, 'rgba(47, 227, 200, 0.28)');
    fg.addColorStop(1, 'rgba(47, 227, 200, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, fanR, rad - half, rad + half);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(rp.x, rp.y);
    ctx.rotate(rad);
    ctx.fillStyle = '#2fe3c8';
    ctx.shadowColor = '#2fe3c8';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 比例尺
    ctx.save();
    const barM = 5;
    const barPx = barM * this.scale;
    const bx = W - barPx - 18;
    const by = H - 22;
    ctx.strokeStyle = 'rgba(180, 230, 225, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + barPx, by);
    ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by + 4);
    ctx.moveTo(bx + barPx, by - 4); ctx.lineTo(bx + barPx, by + 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180, 230, 225, 0.7)';
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillText(`${barM} m`, bx + barPx / 2 - 8, by - 7);
    ctx.restore();

    // 图例
    ctx.save();
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(140, 200, 200, 0.6)';
    ctx.fillText('俯视 · 占据栅格 0.05 m/格', 12, H - 20);
    ctx.restore();
  }
}
