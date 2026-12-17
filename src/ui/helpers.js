/* 通用 UI 工具 */

export function qs(sel, root = document) {
  return root.querySelector(sel);
}

export function el(htmlStr) {
  const t = document.createElement('template');
  t.innerHTML = htmlStr.trim();
  return t.content.firstElementChild;
}

export function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

/** 轻量数据绑定：按 data-v 键更新文本/进度 */
export class Binder {
  constructor(root) {
    this.root = root;
    this.cache = new Map();
  }
  nodes(key) {
    let list = this.cache.get(key);
    if (!list) {
      list = Array.from(this.root.querySelectorAll(`[data-v="${key}"]`));
      this.cache.set(key, list);
    }
    return list;
  }
  text(key, value) {
    for (const n of this.nodes(key)) {
      const v = String(value);
      if (n.textContent !== v) n.textContent = v;
    }
  }
  html(key, value) {
    for (const n of this.nodes(key)) {
      if (n.innerHTML !== value) n.innerHTML = value;
    }
  }
  bar(key, pct) {
    for (const n of this.nodes(key)) n.style.width = `${clamp(pct, 0, 100)}%`;
  }
  attr(key, name, value) {
    for (const n of this.nodes(key)) n.setAttribute(name, value);
  }
  cls(key, cls, on) {
    for (const n of this.nodes(key)) n.classList.toggle(cls, on);
  }
  style(key, prop, value) {
    for (const n of this.nodes(key)) n.style[prop] = value;
  }
}

const uid = () => `w${Math.random().toString(36).slice(2, 8)}`;

/** 迷你折线图 */
export function sparkline(canvas, data, opts = {}) {
  const {
    color = '#2fe3c8', fill = true, min = null, max = null, lineWidth = 1.4, baseline = false,
  } = opts;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(40, rect.width || canvas.clientWidth || 120);
  const H = Math.max(24, rect.height || 34);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!data || data.length < 2) return;
  const lo = min !== null ? min : Math.min(...data);
  const hi = max !== null ? max : Math.max(...data);
  const span = hi - lo || 1;
  const x = (i) => (i / (data.length - 1)) * (W - 2) + 1;
  const y = (v) => H - 2 - ((v - lo) / span) * (H - 4);

  if (baseline) {
    ctx.strokeStyle = 'rgba(120, 200, 200, 0.16)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 2; g++) {
      const gy = (H / 2) * g;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
      ctx.stroke();
    }
  }

  if (fill) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, `${color}44`);
    grd.addColorStop(1, `${color}00`);
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(x(0), H);
    data.forEach((v, i) => ctx.lineTo(x(i), y(v)));
    ctx.lineTo(x(data.length - 1), H);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  data.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x(data.length - 1), y(data[data.length - 1]), 2, 0, Math.PI * 2);
  ctx.fill();
}

/** 环形仪表 */
export function createGauge(container, { size = 74, stroke = 5, color = '#2fe3c8', unit = '' } = {}) {
  const gid = uid();
  container.innerHTML = `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="${color}"/>
      </linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - stroke}" fill="none"
        stroke="rgba(120,200,200,0.13)" stroke-width="${stroke}"/>
      <circle class="g-val" cx="${size / 2}" cy="${size / 2}" r="${size / 2 - stroke}" fill="none"
        stroke="url(#${gid})" stroke-width="${stroke}" stroke-linecap="round"
        stroke-dasharray="${2 * Math.PI * (size / 2 - stroke)}" stroke-dashoffset="${2 * Math.PI * (size / 2 - stroke)}"/>
    </svg>
    <div class="txt"><span>0</span><small>${unit}</small></div>`;
  const circle = container.querySelector('.g-val');
  const txt = container.querySelector('.txt span');
  const circ = 2 * Math.PI * (size / 2 - stroke);
  return (pct, text) => {
    const p = clamp(pct, 0, 100);
    circle.style.strokeDashoffset = `${circ * (1 - p / 100)}`;
    if (text !== undefined) txt.textContent = text;
  };
}

/** 简易开关按钮组 */
export function bindSeg(root, callback) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-seg]');
    if (!btn) return;
    root.querySelectorAll('button[data-seg]').forEach((b) => b.classList.toggle('active', b === btn));
    callback(btn.dataset.seg);
  });
}

export function toggleBtn(btn, on) {
  btn.classList.toggle('primary', on);
}
