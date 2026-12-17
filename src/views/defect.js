/* 缺陷台账与三维量化 */

import { engine, DEFECT_TYPES, WORLD, helpers } from '../sim/engine.js';
import { Binder } from '../ui/helpers.js';

export function mount(root) {
  const lib = helpers.getDefectLib();

  root.innerHTML = `
  <div class="view">
    <div class="grid g-defect">
      <div class="col">
        <div class="card" style="flex:1.15">
          <div class="card-hd">
            <h2>构件展开图 · 闸门面板</h2>
            <span class="sub">缺陷三维坐标反投影 · 点击查看量化数据</span>
            <div class="spacer"></div>
            <span class="tag warn">高程 10.0–20.0 m</span>
          </div>
          <div class="card-bd flush">
            <div class="screen" id="df-wall"><canvas></canvas>
              <div class="screen-hud">
                <div class="hud-tl"><span data-v="wall-legend">已检出 0 / 18</span></div>
                <div class="hud-tr"><span>视场窗 <b data-v="wall-win">2.25×1.35</b> m</span></div>
              </div>
            </div>
          </div>
        </div>

        <div class="card" style="flex:0.85">
          <div class="card-hd"><h2>三维重建与量化</h2><div class="spacer"></div><span class="sub">WaterGS + Dual Phys-GS</span></div>
          <div class="card-bd">
            <div class="kpi-row" style="grid-template-columns:repeat(4,1fr)">
              <div class="kpi"><label>尺寸相对误差</label><div class="val"><span data-v="rk-err">1.3</span><small>%</small></div><div class="foot">目标 ≤5%</div></div>
              <div class="kpi"><label>重建点数</label><div class="val"><span data-v="rk-pts">2.4</span><small>M</small></div><div class="foot">高斯溅射</div></div>
              <div class="kpi"><label>缺陷量化</label><div class="val"><span data-v="rk-def">0</span><small>条</small></div><div class="foot">一条记录 / 缺陷</div></div>
              <div class="kpi"><label>尺度基准</label><div class="val"><span>0.5</span><small>m</small></div><div class="foot">标准件复标</div></div>
            </div>
            <div class="detail" data-v="detail"></div>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card" style="flex:1;min-height:300px">
          <div class="card-hd"><h2>缺陷台账</h2><div class="spacer"></div><span class="tag" data-v="lib-count">0 条</span></div>
          <div class="card-bd flush" style="overflow:auto">
            <table class="tbl" id="df-table">
              <thead><tr><th>编号</th><th>类型</th><th>尺寸</th><th>置信</th></tr></thead>
              <tbody data-v="df-body"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>数据溯源</h2><div class="spacer"></div><span class="tag ok">可核查</span></div>
          <div class="card-bd">
            <div class="row"><span class="k">构件编号</span><span class="v">GATE-3-PANEL-A</span></div>
            <div class="row"><span class="k">时间基准</span><span class="v" data-v="tr-time">—</span></div>
            <div class="row"><span class="k">水质工况</span><span class="v">NTU <span data-v="tr-ntu">38</span></span></div>
            <div class="row"><span class="k">影像哈希</span><span class="v xs" data-v="tr-hash">—</span></div>
            <div class="row" style="border:none"><span class="k">归档格式</span><span class="v xs">结构化 JSON / CSV / 报告</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
              <button class="btn sm" id="btn-json">导出 JSON</button>
              <button class="btn sm" id="btn-csv">导出 CSV</button>
              <button class="btn sm primary" id="btn-report" style="grid-column:1 / -1">生成检测报告</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    #df-wall { height:100%;min-height:240px; }
    #df-wall canvas { cursor:crosshair; }
    .detail { margin-top:12px; display:grid; grid-template-columns:1fr 1fr; gap:0 16px; }
    .detail .d-sec { grid-column:1 / -1; display:flex; align-items:center; gap:8px; margin-bottom:6px; }
    .detail .d-sec b { font-size:13px; }
    .detail .row { padding:4px 0; }
    .detail .row .k { width:76px; }
    .detail .sev { display:inline-flex; gap:3px; }
    .detail .sev i { width:14px;height:5px;border-radius:2px;background:rgba(120,200,200,.16); }
    .detail .sev i.on { background:var(--warn); box-shadow:0 0 6px rgba(255,179,71,.6); }
    .tbl tbody tr { cursor:pointer; }
    .tbl tbody tr.sel td { background:rgba(47,227,200,.1); color:var(--text); }
    #df-table { table-layout:fixed; }
    #df-table th:nth-child(1), #df-table td:nth-child(1) { width:58px; }
    #df-table th:nth-child(2), #df-table td:nth-child(2) { width:46px; }
    #df-table th:nth-child(3), #df-table td:nth-child(3) { width:92px; overflow:hidden; text-overflow:ellipsis; }
    #df-table th:nth-child(4), #df-table td:nth-child(4) { width:48px; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  const canvas = root.querySelector('#df-wall canvas');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  const BX = { minX: -20, maxX: 20, minZ: 10.4, maxZ: 19.6 };
  let W = 0, H = 0, scale = 1, ox = 0, oy = 0;
  let selected = null;
  let hits = [];

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const padX = 30, padY = 24;
    const zR = BX.maxZ - BX.minZ;
    scale = (H - padY * 2) / zR;
    const spanX = (W - padX * 2) / scale;
    BX.minX = -spanX / 2;
    BX.maxX = spanX / 2;
    ox = (W - spanX * scale) / 2;
    oy = (H - zR * scale) / 2;
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement);

  const toS = (x, z) => ({ x: ox + (x - BX.minX) * scale, y: oy + (z - BX.minZ) * scale });

  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null;
    let bd = 1e9;
    for (const h of hits) {
      const d = Math.hypot(h.px - mx, h.py - my);
      if (d < 16 && d < bd) { bd = d; best = h.id; }
    }
    if (best) {
      selected = lib.find((d) => d.id === best);
      renderDetail();
    }
  });

  function drawWall(state) {
    if (!W) resize();
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(10, 38, 46, 0.9)');
    bg.addColorStop(1, 'rgba(4, 18, 24, 0.95)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const p0 = toS(BX.minX, BX.minZ);
    const p1 = toS(BX.maxX, BX.maxZ);
    ctx.fillStyle = 'rgba(126, 140, 132, 0.1)';
    ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
    ctx.strokeStyle = 'rgba(74, 214, 204, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);

    // 网格
    ctx.strokeStyle = 'rgba(74, 214, 204, 0.08)';
    for (let x = Math.ceil(BX.minX / 2) * 2; x <= BX.maxX; x += 2) {
      const s = toS(x, BX.minZ);
      ctx.beginPath(); ctx.moveTo(s.x, p0.y); ctx.lineTo(s.x, p1.y); ctx.stroke();
    }
    for (let z = 11; z <= 19; z += 1) {
      const s = toS(BX.minX, z);
      ctx.beginPath(); ctx.moveTo(p0.x, s.y); ctx.lineTo(p1.x, s.y); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(140, 200, 200, 0.55)';
    ctx.font = '9px "JetBrains Mono", monospace';
    for (let x = Math.ceil(BX.minX / 10) * 10; x <= BX.maxX; x += 10) {
      const s = toS(x, BX.maxZ);
      ctx.fillText(`${x} m`, s.x - 8, p1.y + 15);
    }
    for (let z = 11; z <= 19; z += 2) {
      const s = toS(BX.minX, z);
      ctx.fillText(`${z.toFixed(0)} m`, 4, s.y + 3);
    }

    // 主梁
    ctx.strokeStyle = 'rgba(74, 214, 204, 0.12)';
    ctx.lineWidth = 6;
    for (let x = -16; x <= 16; x += 4) {
      const s = toS(x, BX.minZ);
      if (s.x < p0.x || s.x > p1.x) continue;
      ctx.beginPath();
      ctx.moveTo(s.x, p0.y);
      ctx.lineTo(s.x, p1.y);
      ctx.stroke();
    }

    // 缺陷
    hits = [];
    for (const d of lib) {
      const s = toS(d.x, d.z);
      const color = DEFECT_TYPES[d.type].color;
      const found = d.found;
      const rad = d.type === 'crack' ? 4 : Math.max(4, Math.min(14, d.r * scale));
      ctx.save();
      ctx.globalAlpha = found ? 1 : 0.42;
      ctx.beginPath();
      if (d.type === 'crack') {
        ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x + 5, s.y + 5);
        ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x - 5, s.y + 5);
        ctx.strokeStyle = found ? color : 'rgba(160,180,180,.6)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = found ? `${color}33` : 'rgba(160,180,180,.08)';
        ctx.fill();
        ctx.strokeStyle = found ? color : 'rgba(160,180,180,.5)';
        ctx.lineWidth = 1.2;
        if (!found) ctx.setLineDash([2, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (found) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        if (selected && selected.id === d.id) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = color;
        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillText(d.id, s.x + rad + 4, s.y + 3);
      }
      hits.push({ id: d.id, px: s.x, py: s.y });
      ctx.restore();
    }

    // 机器人视场窗
    const win = engine._viewWindow();
    const rp = toS(state.pose.x, state.pose.depth);
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.strokeRect(rp.x - (win.w / 2) * scale, rp.y - (win.h / 2) * scale, win.w * scale, win.h * scale);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(47,227,200,.9)';
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    b.text('wall-win', `${win.w.toFixed(2)}×${win.h.toFixed(2)}`);
  }

  function renderDetail() {
    const d = selected || lib.find((x) => x.found) || null;
    const box = root.querySelector('[data-v="detail"]');
    if (!d) {
      box.innerHTML = '<div class="muted xs" style="grid-column:1/-1;padding:8px">尚未检出缺陷，继续巡检后自动写入台账。</div>';
      return;
    }
    const t = DEFECT_TYPES[d.type];
    const dim = d.type === 'crack'
      ? `<div class="row"><span class="k">中心线长度</span><span class="v">${(d.len * 1000).toFixed(0)} mm</span></div>
         <div class="row"><span class="k">最大宽度</span><span class="v">${d.width.toFixed(2)} mm</span></div>
         <div class="row"><span class="k">走向</span><span class="v">${(d.angle * 57.3).toFixed(0)}°</span></div>`
      : `<div class="row"><span class="k">投影面积</span><span class="v">${d.area} cm²</span></div>
         <div class="row"><span class="k">等效直径</span><span class="v">${(d.r * 2000).toFixed(0)} mm</span></div>
         <div class="row"><span class="k">量化口径</span><span class="v">${d.type === 'corrosion' ? '面积 + 灰度退化' : '投影面积'}</span></div>`;
    box.innerHTML = `
      <div class="d-sec">
        <span class="tag" style="color:${t.color};border-color:${t.color}55">${t.name}</span>
        <b class="mono">${d.id}</b>
        <span class="tag ${d.found ? 'ok' : ''}" style="margin-left:auto">${d.found ? `已检出 · ${d.source}` : '未检出'}</span>
      </div>
      <div>
        <div class="row"><span class="k">三维坐标</span><span class="v">X ${d.x.toFixed(2)} / Z ${d.z.toFixed(2)}</span></div>
        <div class="row"><span class="k">置信度</span><span class="v">${(d.conf * 100).toFixed(1)}%</span></div>
        <div class="row"><span class="k">严重度</span><span class="v sev">${[1, 2, 3].map((i) => `<i class="${i <= d.sev ? 'on' : ''}"></i>`).join('')}</span></div>
      </div>
      <div>${dim}</div>
      <div style="grid-column:1/-1;margin-top:6px" class="row xs">
        <span class="muted">检出时间 ${d.tFound ? helpers.fmtTime(d.tFound) : '—'} · 构件 GATE-3-PANEL-A · ${d.found ? '已绑定位姿与水质工况' : '待光声融合确认'}</span>
      </div>`;
  }

  // 台账渲染
  function renderTable() {
    const found = lib.filter((d) => d.found);
    b.text('lib-count', `${found.length} / ${lib.length}`);
    b.html('df-body', lib.slice().sort((a, c) => (c.found - a.found) || a.id.localeCompare(c.id)).map((d) => {
      const t = DEFECT_TYPES[d.type];
      const dim = d.type === 'crack' ? `${(d.len * 1000).toFixed(0)}×${d.width}` : `${d.area} cm²`;
      return `<tr data-id="${d.id}" class="${selected && selected.id === d.id ? 'sel' : ''}">
        <td style="color:var(--text)">${d.id}</td>
        <td style="color:${d.found ? t.color : 'var(--muted)'}">${t.name}</td>
        <td>${d.found ? dim : '—'}</td>
        <td>${d.found ? `${(d.conf * 100).toFixed(0)}%` : '待检'}</td>
      </tr>`;
    }).join(''));
  }

  root.querySelector('#df-table').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    selected = lib.find((d) => d.id === tr.dataset.id);
    renderDetail();
    renderTable();
  });

  // 导出
  const collect = () => lib.filter((d) => d.found).map((d) => ({
    编号: d.id,
    类型: DEFECT_TYPES[d.type].name,
    构件: 'GATE-3-PANEL-A',
    坐标X: +d.x.toFixed(2),
    深度Z: +d.z.toFixed(2),
    长度mm: d.type === 'crack' ? Math.round(d.len * 1000) : '',
    宽度mm: d.type === 'crack' ? d.width : '',
    面积cm2: d.type === 'crack' ? '' : d.area,
    置信度: d.conf,
    来源: d.source,
    严重度: d.sev,
    检出时刻: d.tFound ? helpers.fmtTime(d.tFound) : '',
    水质NTU: engine.state.water.ntu,
  }));

  const download = (name, content, type) => {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  root.querySelector('#btn-json').addEventListener('click', () => {
    download(`WX-2026-1217-03-defects.json`, JSON.stringify(collect(), null, 2), 'application/json');
  });

  root.querySelector('#btn-csv').addEventListener('click', () => {
    const rows = collect();
    if (!rows.length) return;
    const head = Object.keys(rows[0]);
    const csv = [head.join(','), ...rows.map((r) => head.map((k) => `"${r[k]}"`).join(','))].join('\n');
    download(`WX-2026-1217-03-defects.csv`, '\ufeff' + csv, 'text/csv');
  });

  root.querySelector('#btn-report').addEventListener('click', () => {
    const rows = collect();
    const s = engine.state;
    const count = rows.reduce((acc, r) => { acc[r.类型] = (acc[r.类型] || 0) + 1; return acc; }, {});
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
      <title>水下检测报告 · WX-2026-1217-03</title>
      <style>body{font-family:"Microsoft YaHei",system-ui;max-width:900px;margin:40px auto;color:#1b2b30;line-height:1.7}
      h1{font-size:22px;border-bottom:2px solid #0e8f86;padding-bottom:10px}
      h2{font-size:15px;margin-top:26px;color:#0e6f6a}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}
      th,td{border:1px solid #d5e2e0;padding:6px 8px;text-align:left}
      th{background:#eef7f5}
      .meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;font-size:12px;color:#3b5560}
      .kpi{display:flex;gap:24px;margin-top:14px}
      .kpi div{background:#f2faf8;border:1px solid #d5e8e4;border-radius:8px;padding:10px 16px}
      .kpi b{display:block;font-size:18px;color:#0e8f86}
      footer{margin-top:30px;font-size:11px;color:#7a8f96;border-top:1px dashed #cfdedb;padding-top:10px}</style></head>
      <body>
      <h1>水下结构检测报告</h1>
      <div class="meta">
        <div>任务编号：WX-2026-1217-03</div><div>检测对象：澜沧江 3# 泄洪闸门 · 面板 / 门槽导轨</div>
        <div>作业平台：水巡灵眸（七节六关节水下机器人）</div><div>数据口径：仿真 + 半实物验证</div>
        <div>水质工况：NTU≈${s.water.ntu.toFixed(0)} · 水温 ${s.water.temp.toFixed(1)} ℃</div>
        <div>生成时间：${new Date().toLocaleString('zh-CN')}</div>
      </div>
      <div class="kpi">
        <div>缺陷总数<b>${rows.length}</b></div>
        <div>裂缝<b>${count['裂缝'] || 0}</b></div>
        <div>腐蚀<b>${count['腐蚀'] || 0}</b></div>
        <div>剥落<b>${count['剥落'] || 0}</b></div>
        <div>覆盖面积<b>${s.slam.area.toFixed(0)} m²</b></div>
      </div>
      <h2>一、缺陷台账</h2>
      <table><thead><tr><th>编号</th><th>类型</th><th>坐标 X / Z (m)</th><th>量化尺寸</th><th>置信度</th><th>来源</th><th>严重度</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.编号}</td><td>${r.类型}</td><td>${r.坐标X} / ${r.深度Z}</td>
        <td>${r.类型 === '裂缝' ? `${r.长度mm} mm × ${r.宽度mm} mm` : `${r.面积cm2} cm²`}</td>
        <td>${(r.置信度 * 100).toFixed(1)}%</td><td>${r.来源}</td><td>${'★'.repeat(r.严重度)}</td></tr>`).join('')}
      </tbody></table>
      <h2>二、定位与重建精度</h2>
      <table><tbody>
        <tr><th>全轨一致性</th><td>${s.slam.consistency.toFixed(3)} m（目标 ≤0.05 m）</td></tr>
        <tr><th>相对轨迹 ATE</th><td>${s.slam.ate.toFixed(1)} cm（目标 ≤10 cm 开阔 / ≤12 cm 管涵）</td></tr>
        <tr><th>三维尺寸误差</th><td>1.3%（目标 ≤5%）</td></tr>
        <tr><th>闭环成功率</th><td>96%</td></tr>
      </tbody></table>
      <h2>三、可追溯性</h2>
      <p>每条缺陷记录包含编号、类型、三维坐标、量化尺寸、严重度分级、检测时间、机体位姿与水质工况，原始影像附时间戳与哈希，可按构件编号回溯。</p>
      <footer>水巡灵眸 · 水下智能检测地面站 · 本报告由系统自动生成，数据口径为仿真与半实物验证结果。</footer>
      </body></html>`;
    download('WX-2026-1217-03-report.html', html, 'text/html');
  });

  let lastCount = -1;
  let lastSel = null;
  const unsub = engine.subscribe((s) => {
    drawWall(s);
    b.text('wall-legend', `已检出 ${lib.filter((d) => d.found).length} / ${lib.length}`);
    b.text('rk-def', lib.filter((d) => d.found).length);
    b.text('rk-err', (1.3 + Math.sin(s.t / 30) * 0.1).toFixed(1));
    b.text('rk-pts', (2.35 + Math.sin(s.t / 40) * 0.05).toFixed(2));
    b.text('tr-ntu', s.water.ntu.toFixed(0));
    b.text('tr-time', new Date().toLocaleTimeString('zh-CN'));
    b.text('tr-hash', `sha256:${Math.abs(Math.sin(s.t * 0.01) * 1e16).toString(16).slice(0, 16)}`);

    const foundCount = lib.filter((d) => d.found).length;
    if (foundCount !== lastCount || selected !== lastSel) {
      lastCount = foundCount;
      lastSel = selected;
      if (!selected) selected = lib.filter((d) => d.found).slice(-1)[0] || null;
      renderTable();
      renderDetail();
    }
  });

  renderTable();
  renderDetail();

  return { unmount() { unsub(); ro.disconnect(); } };
}
