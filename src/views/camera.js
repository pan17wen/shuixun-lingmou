/* 水下实时镜头 */

import { engine, DEFECT_TYPES, CFG, helpers } from '../sim/engine.js';
import { Binder } from '../ui/helpers.js';
import { CameraFeed } from '../render/cameraFeed.js';

export function mount(root) {
  const s = engine.state;
  root.innerHTML = `
  <div class="view">
    <div class="grid g-camera">
      <div class="card">
        <div class="card-hd">
          <h2>水下实时镜头</h2>
          <span class="sub">CAM-01 · 双目基线 42 mm · 1920×1080@30fps · 最低照度 0.01 lux</span>
          <div class="spacer"></div>
          <span class="tag ok" data-v="cam-state">在线</span>
          <span class="tag" data-v="enh-tag">DIVE 增强 · ON</span>
        </div>
        <div class="card-bd flush">
          <div class="screen" id="cam-screen">
            <canvas></canvas>
            <div class="screen-hud">
              <div class="hud-tl">
                <span class="rec">REC</span>
                <span data-v="tc">00:00:00:00</span>
                <span data-v="hud-cam">CAM-01</span>
              </div>
              <div class="hud-tr">
                <span data-v="hud-ntu">NTU 38</span>
                <span data-v="hud-vis">VIS 0.62 m</span>
              </div>
              <div class="hud-bl">
                <div>DEPTH <b data-v="hud-depth">12.60</b> m · ALT <b data-v="hud-alt">9.00</b> m</div>
                <div>HDG <b data-v="hud-hdg">090</b>° · P <b data-v="hud-pitch">-0.6</b>° · R <b data-v="hud-roll">0.4</b>°</div>
              </div>
              <div class="hud-br">
                <div>LIGHT <b data-v="hud-light">68</b>% · GAIN +6 dB</div>
                <div>DEFECT <b data-v="hud-count">0</b> · LATENCY 26 ms</div>
              </div>
              <div class="corner tl"></div><div class="corner tr"></div>
              <div class="corner bl"></div><div class="corner br"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>成像控制</h2><div class="spacer"></div><span class="sub">DIVE</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:12px">
            <div class="ctrl-row">
              <span>图像增强</span>
              <button class="btn sm primary" id="btn-enh">DIVE ON</button>
            </div>
            <div class="ctrl-row">
              <span>检测叠加</span>
              <button class="btn sm primary" id="btn-overlay">显示</button>
            </div>
            <div>
              <div class="ctrl-row" style="margin-bottom:6px"><span>补光光通量</span><b class="mono accent" data-v="light-val">68%</b></div>
              <input type="range" class="slider" id="sl-light" min="0" max="100" value="68">
            </div>
            <div>
              <div class="ctrl-row" style="margin-bottom:6px"><span>水质浊度</span><b class="mono accent" data-v="ntu-val">38 NTU</b></div>
              <input type="range" class="slider" id="sl-ntu" min="4" max="60" value="38">
            </div>
            <div class="ctrl-row">
              <span>数字变焦</span>
              <div class="seg" id="seg-zoom">
                <button data-seg="1" class="active">1×</button>
                <button data-seg="2">2×</button>
                <button data-seg="4">4×</button>
              </div>
            </div>
            <div class="ctrl-row">
              <span>抓拍 / 录制</span>
              <div style="display:flex;gap:6px">
                <button class="btn sm" id="btn-shot">抓拍</button>
                <button class="btn sm danger" id="btn-rec">● 录制</button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>增强指标</h2><div class="spacer"></div><span class="sub">当前帧</span></div>
          <div class="card-bd tight">
            <table class="tbl">
              <thead><tr><th>指标</th><th>原始</th><th>增强后</th></tr></thead>
              <tbody>
                <tr><td class="name">信息熵</td><td>6.21</td><td class="accent" data-v="m-entropy">7.36</td></tr>
                <tr><td class="name">对比度</td><td>27.4</td><td class="accent" data-v="m-contrast">54.2</td></tr>
                <tr><td class="name">PSNR</td><td>—</td><td class="accent" data-v="m-psnr">24.7 dB</td></tr>
                <tr><td class="name">SSIM</td><td>—</td><td class="accent" data-v="m-ssim">0.87</td></tr>
              </tbody>
            </table>
            <div class="row xs" style="border:none"><span class="muted">浑浊工况 NTU≈45 估算值</span></div>
          </div>
        </div>

        <div class="card" style="flex:1;min-height:170px">
          <div class="card-hd">
            <h2>实时检出</h2>
            <div class="spacer"></div>
            <span class="tag" data-v="det-count">0</span>
          </div>
          <div class="card-bd flush" style="padding:8px;overflow:auto">
            <div class="det-list" data-v="det-list"></div>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    .ctrl-row { display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--text-dim); }
    .slider { -webkit-appearance:none;width:100%;height:4px;border-radius:4px;background:rgba(120,200,200,.16);outline:none; }
    .slider::-webkit-slider-thumb { -webkit-appearance:none;width:13px;height:13px;border-radius:50%;background:var(--accent);
      box-shadow:0 0 10px rgba(47,227,200,.7);cursor:pointer;border:2px solid #03201c; }
    .det-list { display:flex;flex-direction:column;gap:6px; }
    .det-item { display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--line);border-radius:7px;
      background:rgba(8,30,40,.6);font-family:var(--mono);font-size:10px; }
    .det-item .dt { width:6px;height:6px;border-radius:50%;flex:none;box-shadow:0 0 8px currentColor;background:currentColor; }
    .det-item .id { color:var(--text);font-weight:600; }
    .det-item .meta { color:var(--muted);font-size:9px; }
    .det-item .cf { margin-left:auto;color:var(--accent); }
    .det-item .bar { width:38px;height:3px;border-radius:3px;background:rgba(120,200,200,.15);overflow:hidden;flex:none; }
    .det-item .bar i { display:block;height:100%;background:var(--accent); }
    #cam-screen { height:100%;min-height:320px; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  const canvas = root.querySelector('#cam-screen canvas');
  const feed = new CameraFeed(canvas, helpers.getDefectLib());
  const ro = new ResizeObserver(() => feed.resize());
  ro.observe(canvas.parentElement);

  // 控件
  const enhBtn = root.querySelector('#btn-enh');
  const overlayBtn = root.querySelector('#btn-overlay');
  const light = root.querySelector('#sl-light');
  const ntu = root.querySelector('#sl-ntu');
  const recBtn = root.querySelector('#btn-rec');

  const setEnh = (on) => {
    engine.state.camera.enhance = on;
    enhBtn.textContent = on ? 'DIVE ON' : 'DIVE OFF';
    enhBtn.classList.toggle('primary', on);
  };
  enhBtn.addEventListener('click', () => setEnh(!engine.state.camera.enhance));

  let overlay = true;
  overlayBtn.addEventListener('click', () => {
    overlay = !overlay;
    feed.opts.overlay = overlay;
    overlayBtn.textContent = overlay ? '显示' : '隐藏';
    overlayBtn.classList.toggle('primary', overlay);
  });

  light.addEventListener('input', () => {
    engine.state.camera.lights = +light.value;
    b.text('light-val', `${light.value}%`);
  });
  ntu.addEventListener('input', () => {
    engine.state.water.ntu = +ntu.value;
    b.text('ntu-val', `${ntu.value} NTU`);
  });

  root.querySelector('#seg-zoom').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-seg]');
    if (!btn) return;
    root.querySelectorAll('#seg-zoom button').forEach((x) => x.classList.toggle('active', x === btn));
    engine.state.camera.zoom = +btn.dataset.seg;
  });

  let recording = false;
  recBtn.addEventListener('click', () => {
    recording = !recording;
    recBtn.textContent = recording ? '■ 停止' : '● 录制';
  });

  root.querySelector('#btn-shot').addEventListener('click', () => {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `WX-CAM01-${Date.now()}.png`;
    a.click();
  });

  let detSig = '';
  let lastTc = 0;

  const unsub = engine.subscribe((st, dt) => {
    feed.render(st, dt);
    b.text('hud-ntu', `NTU ${st.water.ntu.toFixed(0)}`);
    b.text('hud-vis', `VIS ${st.water.vis.toFixed(2)} m`);
    b.text('hud-depth', st.pose.depth.toFixed(2));
    b.text('hud-alt', st.env.altitude.toFixed(2));
    b.text('hud-hdg', String(Math.round((st.pose.yaw + 360) % 360)).padStart(3, '0'));
    b.text('hud-pitch', st.pose.pitch.toFixed(1));
    b.text('hud-roll', st.pose.roll.toFixed(1));
    b.text('hud-light', st.camera.lights.toFixed(0));
    b.text('hud-count', st.defects.length);
    b.text('enh-tag', st.camera.enhance ? 'DIVE 增强 · ON' : 'DIVE 增强 · OFF');
    b.cls('enh-tag', 'ok', st.camera.enhance);
    b.text('cam-state', st.sensors.camera.status);
    b.cls('cam-state', 'danger', st.sensors.camera.status !== '正常');

    const f = 30;
    const frame = Math.floor((st.t * f) % f);
    const sec = Math.floor(st.t);
    b.text('tc', `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}:${String(frame).padStart(2, '0')}`);

    if (performance.now() - lastTc > 700) {
      lastTc = performance.now();
      const k = st.water.ntu / 45;
      b.text('m-entropy', (6.9 + 0.45 * k + Math.random() * 0.05).toFixed(2));
      b.text('m-contrast', (46 + 8 * k + Math.random() * 2).toFixed(1));
      b.text('m-psnr', `${(22.6 + 2.2 * k + Math.random() * 0.6).toFixed(1)} dB`);
      b.text('m-ssim', (0.82 + 0.05 * k + Math.random() * 0.01).toFixed(2));
    }

    const vis = st.detections.filter((d) => d.conf > 0.28).sort((a, c) => c.conf - a.conf);
    const sig = vis.map((d) => `${d.id}${d.conf.toFixed(2)}`).join(',');
    if (sig !== detSig) {
      detSig = sig;
      b.text('det-count', `${vis.length} 处`);
      b.html('det-list', vis.map((d) => {
        const t = DEFECT_TYPES[d.type];
        const dim = d.type === 'crack' ? `${(d.len * 1000).toFixed(0)}mm / w${d.width}` : `${d.area}cm²`;
        return `<div class="det-item" style="color:${t.color}">
          <i class="dt"></i>
          <span class="id" style="color:var(--text)">${d.id}</span>
          <span class="meta">${t.name} · ${dim}</span>
          <span class="bar"><i style="width:${(d.conf * 100).toFixed(0)}%"></i></span>
          <span class="cf">${(d.conf * 100).toFixed(0)}%</span>
        </div>`;
      }).join('') || '<div class="muted xs" style="padding:8px">当前视场内暂无目标，移动至缺陷区域后自动检出</div>');
    }

    if (Math.abs(+ntu.value - st.water.ntu) > 0.5 && document.activeElement !== ntu) ntu.value = Math.round(st.water.ntu);
  });

  return { unmount() { unsub(); ro.disconnect(); } };
}
