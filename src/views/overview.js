/* 总览 · 应急指挥台（融合操控） */

import { engine, CFG, helpers } from '../sim/engine.js';
import { Binder, createGauge, bindSeg } from '../ui/helpers.js';
import { CameraFeed } from '../render/cameraFeed.js';
import { SonarView } from '../render/sonarView.js';

export function mount(root) {
  root.innerHTML = `
  <div class="view">
    <div class="grid g-overview">
      <!-- 实时镜头 -->
      <div class="card cam-card">
        <div class="card-hd">
          <h2>水下实时镜头</h2>
          <span class="sub">CAM-01 双目 · DIVE 增强</span>
          <div class="spacer"></div>
          <span class="tag ok" data-v="cam-state">在线</span>
        </div>
        <div class="card-bd flush">
          <div class="screen" id="ov-cam">
            <canvas></canvas>
            <div class="screen-hud">
              <div class="hud-tl"><span class="rec">REC</span><span data-v="cam-mode">DIVE ON</span></div>
              <div class="hud-tr"><span data-v="cam-depth">D 12.60 m</span></div>
              <div class="hud-bl">
                <div>HDG <span data-v="cam-hdg">090</span>° · PITCH <span data-v="cam-pitch">-0.6</span>°</div>
                <div>WORK DIST <span data-v="cam-dist">1.25</span> m · LIGHT <span data-v="cam-light">68</span>%</div>
              </div>
              <div class="hud-br">
                <div data-v="cam-ntu">NTU 38 · VIS 0.62 m</div>
                <div>DEFECT <span data-v="cam-count">0</span> · FPS 30</div>
              </div>
              <div class="corner tl"></div><div class="corner tr"></div>
              <div class="corner bl"></div><div class="corner br"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 机器人实时状态 -->
      <div class="card status-card">
        <div class="card-hd">
          <h2>机器人实时状态</h2>
          <span class="sub">七节六关节 · 六自由度</span>
          <div class="spacer"></div>
          <span class="tag" data-v="task-tag">巡检中</span>
        </div>
        <div class="card-bd" style="display:flex;flex-direction:column;gap:9px;overflow-y:auto">
          <div class="attitude" id="ov-attitude" style="height:86px">
            <div class="att-sky" data-v="att-sky"></div>
            <div class="att-reticle"><div class="att-h"></div><div class="att-v"></div></div>
            <div class="att-readout">
              <div><span>R</span><b data-v="att-roll">0.0</b><small>°</small></div>
              <div><span>P</span><b data-v="att-pitch">-0.6</b><small>°</small></div>
              <div><span>Y</span><b data-v="att-yaw">90</b><small>°</small></div>
            </div>
          </div>

          <div class="dof-grid">
            <div class="dof"><span>纵荡 SURGE</span><b data-v="dof-surge">0.02</b><i class="bar"><i data-v="bar-surge"></i></i></div>
            <div class="dof"><span>横荡 SWAY</span><b data-v="dof-sway">-0.24</b><i class="bar"><i data-v="bar-sway"></i></i></div>
            <div class="dof"><span>升沉 HEAVE</span><b data-v="dof-heave">0.00</b><i class="bar"><i data-v="bar-heave"></i></i></div>
            <div class="dof"><span>横滚 ROLL</span><b data-v="dof-roll">0.4</b><i class="bar"><i data-v="bar-roll"></i></i></div>
            <div class="dof"><span>俯仰 PITCH</span><b data-v="dof-pitch">-0.6</b><i class="bar"><i data-v="bar-pitch"></i></i></div>
            <div class="dof"><span>艏摇 YAW</span><b data-v="dof-yaw">90.0</b><i class="bar"><i data-v="bar-yaw"></i></i></div>
          </div>

          <div class="joint-list" data-v="joints"></div>

          <div class="chips">
            <span class="tag ok" data-v="chip-fog">FOG 正常</span>
            <span class="tag ok" data-v="chip-dvl">DVL 底锁</span>
            <span class="tag ok" data-v="chip-depth">深度计 正常</span>
            <span class="tag ok" data-v="chip-sonar">声呐 正常</span>
            <span class="tag ok" data-v="chip-cam">相机 正常</span>
          </div>
        </div>
      </div>

      <!-- 应急操控 -->
      <div class="card ctl-card">
        <div class="card-hd">
          <h2>现场操控 · 应急</h2>
          <div class="spacer"></div>
          <span class="sub" style="opacity:.7">↕ 滚轮</span>
          <span class="tag ok" data-v="ctl-link">链路正常</span>
        </div>
        <div class="card-bd" style="display:flex;flex-direction:column;gap:10px;overflow-y:auto">
          <div class="seg" id="ov-mode" style="width:100%;justify-content:space-between">
            <button data-seg="auto" class="active">自动</button>
            <button data-seg="semi">半自动</button>
            <button data-seg="manual">人工</button>
          </div>
          <div class="hint xs" data-v="mode-hint" style="padding:5px 8px">自主巡航 · 避障在线</div>

          <div class="stick mini" id="ov-stick">
            <div class="stick-knob" id="ov-knob" style="width:38px;height:38px;margin:-19px 0 0 -19px;transform:translate(0,0)"></div>
          </div>
          <div class="stick-cap">
            <span>← 横移</span><span>纵移 ↑</span><span>横移 →</span>
          </div>

          <div>
            <div class="ctrl-row"><span>升沉</span><b class="mono accent" data-v="heave-val">0.00</b></div>
            <input type="range" class="slider" id="ov-heave" min="-100" max="100" value="0">
          </div>
          <div>
            <div class="ctrl-row"><span>艏摇</span><b class="mono accent" data-v="yaw-val">0.00</b></div>
            <input type="range" class="slider" id="ov-yaw" min="-100" max="100" value="0">
          </div>

          <div class="ctl-grid">
            <button class="btn sm" id="ov-hover">定点悬停</button>
            <button class="btn sm" id="ov-resume">恢复巡检</button>
            <button class="btn sm warnbtn" id="ov-ascend">应急上浮</button>
            <button class="btn sm danger" id="ov-stop">急停</button>
          </div>

          <div>
            <div class="row xs" style="border:none;padding:2px 0"><span class="muted">推进器推力 / kgf</span><span class="v muted" data-v="ctl-mode">自动分配</span></div>
            <div class="thr-mini" data-v="thr-mini"></div>
          </div>

          <div class="mini-rows">
            <div class="row"><span class="k">电量</span><span class="v"><b data-v="ctl-batt">87.4</b>% · <b data-v="ctl-rem">3.6</b> h</span></div>
            <div class="row"><span class="k">链路</span><span class="v"><b data-v="ctl-lat">26</b> ms · <b data-v="ctl-q">96</b>%</span></div>
            <div class="row" style="border:none"><span class="k">失联计时</span><span class="v"><b data-v="ctl-lost">0.0</b> s</span></div>
          </div>

          <div style="margin-top:auto">
            <div class="row xs" style="border:none;padding-bottom:4px"><span class="muted">最新事件</span><a href="#/alarm" class="accent" style="margin-left:auto;text-decoration:none">全部 →</a></div>
            <div class="alarm-list" data-v="events" style="max-height:108px"></div>
          </div>
        </div>
      </div>

      <!-- 环境与任务 -->
      <div class="card env-card">
        <div class="card-hd">
          <h2>水下环境与任务</h2>
          <div class="spacer"></div>
          <span class="tag" data-v="env-tag">浑浊</span>
        </div>
        <div class="card-bd" style="display:flex;flex-direction:column;gap:9px">
          <div class="env-strip">
            <div><label>深度</label><b data-v="env-depth">12.60</b><small>m</small></div>
            <div><label>离底</label><b data-v="env-alt">9.00</b><small>m</small></div>
            <div><label>贴壁</label><b data-v="env-wall">1.25</b><small>m</small></div>
            <div><label>浊度</label><b data-v="env-ntu">38</b><small>NTU</small></div>
            <div><label>流速</label><b data-v="env-cur">0.12</b><small>m/s</small></div>
            <div><label>水温</label><b data-v="env-temp">14.2</b><small>℃</small></div>
          </div>
          <div class="water-strip"><i data-v="water-mark" style="left:58%"></i></div>

          <div style="display:flex;align-items:center;gap:8px;margin-top:2px">
            <div class="gauge-ring" id="ov-gauge" style="width:56px;height:56px"></div>
            <div style="flex:1;min-width:0">
              <div class="ctrl-row"><span>覆盖进度</span><b class="mono accent" data-v="coverage">0.0%</b></div>
              <div class="bar" style="margin-top:4px"><i data-v="bar-coverage" style="width:0%"></i></div>
              <div class="row xs" style="border:none;padding-top:4px;padding-bottom:0">
                <span class="muted">测线 <b data-v="row-progress">1/5</b> · 已检 <b data-v="area">0</b> m²</span>
                <span class="v xs" style="color:var(--text-dim)">ATE <b data-v="ate">7.0</b> cm</span>
              </div>
            </div>
          </div>

          <div>
            <div class="ctrl-row"><span>光声融合</span><span class="mono xs">光学 <b data-v="w-opt">0.62</b> / 声呐 <b data-v="w-aco">0.38</b></span></div>
            <div class="fusion-bar"><i class="opt" data-v="fusion-opt" style="width:62%"></i><i class="aco" data-v="fusion-aco" style="width:38%"></i></div>
          </div>

          <div class="def-summary">
            <span class="tag" style="color:#2fe3c8;border-color:rgba(47,227,200,.3)">裂缝 <b data-v="cnt-crack">0</b></span>
            <span class="tag" style="color:#ffb347;border-color:rgba(255,179,71,.3)">腐蚀 <b data-v="cnt-corr">0</b></span>
            <span class="tag" style="color:#ff8fa0;border-color:rgba(255,143,160,.3)">剥落 <b data-v="cnt-spall">0</b></span>
            <span class="v xs" style="margin-left:auto;color:var(--text-dim)">共 <b data-v="defects">0</b> 处</span>
          </div>
        </div>
      </div>

      <!-- 声呐 -->
      <div class="card sonar-card">
        <div class="card-hd">
          <h2>声呐检测</h2>
          <span class="sub">M1200D · 1200 kHz · 512 波束</span>
          <div class="spacer"></div>
          <span class="tag" data-v="sonar-tracks">0 目标</span>
        </div>
        <div class="card-bd flush">
          <div class="screen" id="ov-sonar"><canvas></canvas></div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    .attitude { position:relative;border-radius:9px;overflow:hidden;border:1px solid var(--line);background:#04141b;flex:none; }
    .att-sky { position:absolute;left:-40%;top:-140%;width:180%;height:380%;
      background:linear-gradient(180deg,#0a3b4a 0%,#0d5162 48%,#124a3f 48%,#0a2a26 100%);
      transition:transform .08s linear; }
    .att-sky::after { content:""; position:absolute; inset:0;
      background:repeating-linear-gradient(0deg, rgba(220,255,250,.14) 0 1px, transparent 1px 26px); }
    .att-reticle { position:absolute;inset:0;display:grid;place-items:center; }
    .att-reticle .att-h { position:absolute;width:110px;height:1px;background:rgba(47,227,200,.55); }
    .att-reticle .att-v { position:absolute;width:1px;height:24px;background:rgba(47,227,200,.4); }
    .att-readout { position:absolute;right:8px;top:6px;display:flex;gap:10px;font-family:var(--mono);font-size:10px; }
    .att-readout span { color:var(--muted);margin-right:2px; }
    .att-readout b { color:var(--accent);font-weight:600; }
    .att-readout small { color:var(--muted);font-size:8px; }

    .dof-grid { display:grid;grid-template-columns:1fr 1fr;gap:6px 14px; }
    .dof { font-family:var(--mono);font-size:9px;color:var(--muted);display:flex;flex-direction:column;gap:3px; }
    .dof b { color:var(--text);font-size:11px;font-weight:600; }
    .dof .bar { height:3px; }
    .chips { display:flex;flex-wrap:wrap;gap:5px; }

    .fusion-bar { display:flex;height:6px;border-radius:4px;overflow:hidden;margin-top:5px;background:rgba(120,200,200,.1); }
    .fusion-bar i { display:block;height:100%;transition:width .3s; }
    .fusion-bar .opt { background:linear-gradient(90deg,#2fe3c8,#57c8ff); }
    .fusion-bar .aco { background:linear-gradient(90deg,#ffb347,#ff8f6b); }

    .env-strip { display:grid;grid-template-columns:repeat(3,1fr);gap:7px 6px; }
    .env-strip > div { display:flex;flex-direction:column;gap:1px; }
    .env-strip label { font-size:9px;color:var(--muted);letter-spacing:.4px; }
    .env-strip b { font-family:var(--mono);font-size:13px;font-weight:600;color:var(--text); }
    .env-strip small { font-family:var(--mono);font-size:8px;color:var(--muted);margin-left:2px; }

    .def-summary { display:flex;align-items:center;gap:6px;margin-top:auto; }
    .def-summary .tag b { color:inherit;font-weight:700; }

    .g-overview { grid-template-columns:318px minmax(0,1fr) 312px;
      grid-template-rows:minmax(0,1.08fr) minmax(0,0.92fr); }
    .g-overview .status-card { grid-column:1;grid-row:1; }
    .g-overview .env-card { grid-column:1;grid-row:2; }
    .g-overview .cam-card { grid-column:2;grid-row:1; }
    .g-overview .sonar-card { grid-column:2;grid-row:2; }
    .g-overview .ctl-card { grid-column:3;grid-row:1 / span 2; }

    /* 右侧操控列：独立滚动区，滚轮可查看下方全部内容 */
    .g-overview .ctl-card { min-height:0; }
    .g-overview .ctl-card .card-bd { min-height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain;
      padding-right:6px; scrollbar-gutter:stable; }
    /* 禁止子块被压扁：空间不足时整体滚动而不是挤压内容 */
    .g-overview .ctl-card .card-bd > * { flex:0 0 auto; }
    .g-overview .ctl-card .card-bd::-webkit-scrollbar { width:6px; }
    .g-overview .ctl-card .card-bd::-webkit-scrollbar-thumb { background:rgba(47,227,200,.4); border-radius:6px; }
    .g-overview .ctl-card .card-bd::-webkit-scrollbar-track { background:rgba(74,214,204,.06); border-radius:6px; }

    .stick.mini { width:140px;height:140px;align-self:center; }
    .stick.mini::before { inset:26%; }
    .stick.mini .stick-knob { width:40px;height:40px;margin:-20px 0 0 -20px; }
    .stick-cap { display:flex;justify-content:space-between;width:140px;align-self:center;
      font-family:var(--mono);font-size:8px;color:var(--muted);margin-top:-4px; }
    .ctl-grid { display:grid;grid-template-columns:1fr 1fr;gap:7px; }
    .thr-mini { display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-top:4px; }
    .thr-mini > div { display:flex;flex-direction:column;align-items:center;gap:3px;font-family:var(--mono);font-size:8px;color:var(--muted); }
    .thr-mini .col { width:100%;height:34px;border-radius:3px;background:rgba(120,200,200,.1);position:relative;overflow:hidden;display:flex;align-items:flex-end; }
    .thr-mini .col i { display:block;width:100%;background:linear-gradient(180deg,#2fe3c8,rgba(47,227,200,.25)); }
    .thr-mini .fail { background:rgba(255,91,110,.14); }
    .mini-rows .row { padding:4px 0; font-size:10.5px; }
    .ctrl-row { display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:var(--text-dim); }
    .slider { -webkit-appearance:none;width:100%;height:4px;border-radius:4px;background:rgba(120,200,200,.16);outline:none;margin-top:4px; }
    .slider::-webkit-slider-thumb { -webkit-appearance:none;width:12px;height:12px;border-radius:50%;background:var(--accent);
      box-shadow:0 0 10px rgba(47,227,200,.7);cursor:pointer;border:2px solid #03201c; }
    .hint { font-size:9.5px;line-height:1.5;color:var(--muted);background:rgba(47,227,200,.05);
      border:1px solid rgba(74,214,204,.12);border-radius:6px; }
    #ov-cam, #ov-sonar { height:100%; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  const state = engine.state;
  const lib = helpers.getDefectLib();

  const camCanvas = root.querySelector('#ov-cam canvas');
  const sonarCanvas = root.querySelector('#ov-sonar canvas');
  const cam = new CameraFeed(camCanvas, lib);
  const sonar = new SonarView(sonarCanvas, state);
  const gauge = createGauge(root.querySelector('#ov-gauge'), { size: 56, stroke: 4, unit: '%' });

  const ro = new ResizeObserver(() => {
    cam.resize();
    sonar.resize();
  });
  [camCanvas, sonarCanvas].forEach((c) => ro.observe(c.parentElement));

  /* ---------------- 操控交互 ---------------- */

  bindSeg(root.querySelector('#ov-mode'), (mode) => {
    engine.setMode(mode);
    b.text('mode-hint', mode === 'auto'
      ? '自主巡航 · 避障在线'
      : mode === 'semi'
        ? '人工修正 + 自主执行'
        : '操作手直接操纵 · 避障在线');
    resetStick();
  });

  const stick = root.querySelector('#ov-stick');
  const knob = root.querySelector('#ov-knob');
  let dragging = false;
  const apply = (e) => {
    const r = stick.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    knob.style.transform = `translate(${dx * 46}px, ${dy * 46}px)`;
    engine.setManual({ sway: dx * 0.4, surge: -dy * 0.4 });
  };
  stick.addEventListener('pointerdown', (e) => {
    dragging = true;
    stick.setPointerCapture(e.pointerId);
    apply(e);
  });
  stick.addEventListener('pointermove', (e) => { if (dragging) apply(e); });
  stick.addEventListener('pointerup', () => { dragging = false; resetStick(); });
  stick.addEventListener('pointercancel', () => { dragging = false; resetStick(); });

  function resetStick() {
    knob.style.transform = 'translate(0px, 0px)';
    engine.setManual({ sway: 0, surge: 0 });
  }

  const heave = root.querySelector('#ov-heave');
  const yaw = root.querySelector('#ov-yaw');
  heave.addEventListener('input', () => {
    engine.setManual({ heave: -(heave.value / 100) * 0.3 });
    b.text('heave-val', ((heave.value / 100) * 0.3).toFixed(2));
  });
  heave.addEventListener('change', () => {
    heave.value = 0;
    engine.setManual({ heave: 0 });
    b.text('heave-val', '0.00');
  });
  yaw.addEventListener('input', () => {
    engine.setManual({ yawRate: (yaw.value / 100) * 0.5 });
    b.text('yaw-val', ((yaw.value / 100) * 0.5).toFixed(2));
  });
  yaw.addEventListener('change', () => {
    yaw.value = 0;
    engine.setManual({ yawRate: 0 });
    b.text('yaw-val', '0.00');
  });

  root.querySelector('#ov-hover').addEventListener('click', () => engine.hover());
  root.querySelector('#ov-resume').addEventListener('click', () => engine.resume());
  root.querySelector('#ov-ascend').addEventListener('click', () => engine.ascend());
  const stopBtn = root.querySelector('#ov-stop');
  stopBtn.addEventListener('click', () => {
    engine.state.running = !engine.state.running;
    stopBtn.textContent = engine.state.running ? '急停' : '继续';
    stopBtn.classList.toggle('primary', !engine.state.running);
  });

  let jointSig = '';
  let thrSig = '';
  let eventSig = '';

  const unsub = engine.subscribe((s, dt) => {
    cam.render(s, dt);
    sonar.render(s, dt);

    // 镜头
    b.text('cam-mode', s.camera.enhance ? 'DIVE ON' : 'DIVE OFF');
    b.text('cam-depth', `D ${s.pose.depth.toFixed(2)} m`);
    b.text('cam-hdg', String(Math.round((s.pose.yaw + 360) % 360)).padStart(3, '0'));
    b.text('cam-pitch', s.pose.pitch.toFixed(1));
    b.text('cam-dist', s.env.wallDist.toFixed(2));
    b.text('cam-light', s.camera.lights.toFixed(0));
    b.text('cam-ntu', `NTU ${s.water.ntu.toFixed(0)} · VIS ${s.water.vis.toFixed(2)} m`);
    b.text('cam-count', s.defects.length);
    b.text('cam-state', s.sensors.camera.status);
    b.cls('cam-state', 'danger', s.sensors.camera.status !== '正常');

    // 姿态
    const sky = root.querySelector('[data-v="att-sky"]');
    if (sky) sky.style.transform = `rotate(${-s.pose.roll}deg) translateY(${s.pose.pitch * 1.6}px)`;
    b.text('att-roll', s.pose.roll.toFixed(1));
    b.text('att-pitch', s.pose.pitch.toFixed(1));
    b.text('att-yaw', s.pose.yaw.toFixed(0));
    b.text('task-tag', s.task);

    b.text('dof-surge', s.vel.surge.toFixed(2));
    b.text('dof-sway', s.vel.sway.toFixed(2));
    b.text('dof-heave', s.vel.heave.toFixed(2));
    b.text('dof-roll', s.pose.roll.toFixed(1));
    b.text('dof-pitch', s.pose.pitch.toFixed(1));
    b.text('dof-yaw', s.pose.yaw.toFixed(1));
    b.bar('bar-surge', Math.abs(s.vel.surge) / 0.45 * 100);
    b.bar('bar-sway', Math.abs(s.vel.sway) / 0.45 * 100);
    b.bar('bar-heave', Math.abs(s.vel.heave) / 0.3 * 100);
    b.bar('bar-roll', Math.abs(s.pose.roll) / 10 * 100);
    b.bar('bar-pitch', Math.abs(s.pose.pitch) / 10 * 100);
    b.bar('bar-yaw', ((s.pose.yaw + 180) % 360) / 360 * 100);

    const sig = s.joints.map((j) => j.angle.toFixed(1)).join(',');
    if (sig !== jointSig) {
      jointSig = sig;
      b.html('joints', s.joints.map((j, i) => {
        const p = Math.abs(j.angle) / CFG.body.jointOper * 50;
        const left = j.angle >= 0 ? 50 : 50 - p;
        return `<div class="joint"><span>J${i + 1}</span>
          <span class="jr"><i style="left:${left}%;width:${p}%"></i></span>
          <span class="val">${j.angle >= 0 ? '+' : ''}${j.angle.toFixed(1)}°</span></div>`;
      }).join(''));
    }

    b.text('chip-fog', `FOG ${s.sensors.fog.status}`);
    b.text('chip-dvl', `DVL ${s.sensors.dvl.status}`);
    b.text('chip-depth', `深度计 ${s.sensors.depth.status}`);
    b.text('chip-sonar', `声呐 ${s.sensors.sonar.status}`);
    b.text('chip-cam', `相机 ${s.sensors.camera.status}`);
    b.cls('chip-cam', 'danger', s.sensors.camera.status !== '正常');
    b.cls('chip-dvl', 'warn', s.sensors.dvl.status !== '底锁');

    // 推进器迷你柱
    const tSig = s.thrusters.map((t) => `${t.thrust.toFixed(1)}${t.health}`).join(',');
    if (tSig !== thrSig) {
      thrSig = tSig;
      b.html('thr-mini', s.thrusters.map((t) => `
        <div>
          <span class="col ${t.health === 'fail' ? 'fail' : ''}">
            <i style="height:${Math.min(100, Math.abs(t.thrust) / 5 * 100)}%"></i>
          </span>
          <span>${t.id}</span>
        </div>`).join(''));
    }
    b.text('ctl-mode', s.mode === 'auto' ? '自动分配' : s.mode === 'semi' ? '辅助分配' : '手动分配');
    b.text('ctl-link', s.link.status === '正常' ? `链路 ${s.link.quality.toFixed(0)}%` : '链路中断');
    b.cls('ctl-link', 'danger', s.link.status !== '正常');
    b.text('ctl-batt', s.power.pct.toFixed(1));
    b.text('ctl-rem', s.power.remaining.toFixed(1));
    b.text('ctl-lat', s.link.latency);
    b.text('ctl-q', s.link.quality.toFixed(0));
    b.text('ctl-lost', s.link.lostFor.toFixed(1));

    // 环境
    b.text('env-depth', s.pose.depth.toFixed(2));
    b.text('env-alt', s.env.altitude.toFixed(1));
    b.text('env-wall', s.env.wallDist.toFixed(2));
    b.text('env-ntu', s.water.ntu.toFixed(0));
    b.text('env-cur', s.water.current.toFixed(2));
    b.text('env-temp', s.water.temp.toFixed(1));
    b.text('env-tag', s.water.ntu > 30 ? '浑浊' : '清澈');
    b.cls('env-tag', 'ok', s.water.ntu <= 30);
    b.style('water-mark', 'left', `${Math.min(98, (s.water.ntu / 70) * 100)}%`);

    // 任务
    gauge(s.power.pct, s.power.pct.toFixed(0));
    b.text('coverage', `${s.slam.coverage.toFixed(1)}%`);
    b.bar('bar-coverage', s.slam.coverage);
    b.text('row-progress', `${Math.min(s.rowIndex + 1, 5)}/5`);
    b.text('area', s.slam.area.toFixed(0));
    b.text('ate', s.slam.ate.toFixed(1));
    b.text('w-opt', s.fusion.optical.toFixed(2));
    b.text('w-aco', s.fusion.acoustic.toFixed(2));
    b.style('fusion-opt', 'width', `${s.fusion.optical * 100}%`);
    b.style('fusion-aco', 'width', `${s.fusion.acoustic * 100}%`);

    const counts = { crack: 0, corrosion: 0, spall: 0 };
    s.defects.forEach((d) => { counts[d.type] += 1; });
    b.text('cnt-crack', counts.crack);
    b.text('cnt-corr', counts.corrosion);
    b.text('cnt-spall', counts.spall);
    b.html('defects', `${s.defects.length}`);

    b.text('sonar-tracks', `${s.sonar.targets.length} 目标`);

    // 事件
    const eSig = s.events.slice(0, 3).map((e) => e.id).join(',');
    if (eSig !== eventSig) {
      eventSig = eSig;
      b.html('events', s.events.slice(0, 3).map((e) => `
        <div class="alarm ${e.level}">
          <span class="a-time">${e.time}</span>
          <div class="a-body"><div class="a-title">${e.title}</div></div>
        </div>`).join('') || '<div class="muted xs" style="padding:8px">暂无事件</div>');
    }
  });

  return {
    unmount() {
      unsub();
      ro.disconnect();
    },
  };
}
