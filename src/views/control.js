/* 操控台 */

import { engine, CFG } from '../sim/engine.js';
import { Binder, bindSeg, sparkline } from '../ui/helpers.js';

export function mount(root) {
  root.innerHTML = `
  <div class="view">
    <div class="grid g-control">
      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>工作模式</h2><div class="spacer"></div><span class="tag ok" data-v="ctl-task">巡检中</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:10px">
            <div class="seg" id="seg-mode" style="width:100%;justify-content:space-between">
              <button data-seg="auto" class="active">自动巡检</button>
              <button data-seg="semi">半自动</button>
              <button data-seg="manual">人工接管</button>
            </div>
            <div class="hint" data-v="mode-hint">按预设测线自主巡航，避障在线；操作手仅监视。</div>
            <div class="row"><span class="k">作业状态</span><span class="v"><b data-v="ctl-state">巡检中</b></span></div>
            <div class="row" style="border:none"><span class="k">测线进度</span><span class="v"><b data-v="ctl-row">1 / 5</b></span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>运动控制</h2><div class="spacer"></div><span class="sub">六自由度</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:14px;align-items:center">
            <div class="stick-wrap">
              <div class="stick" id="stick">
                <div class="stick-knob" id="knob" style="transform:translate(0,0)"></div>
              </div>
              <div class="stick-labels"><span>横移左</span><span>纵移前</span><span>横移右</span></div>
            </div>
            <div style="width:100%">
              <div class="ctrl-row" style="margin-bottom:5px"><span>升沉（上浮 / 下潜）</span><b class="mono accent" data-v="heave-val">0.00</b></div>
              <input type="range" class="slider" id="sl-heave" min="-100" max="100" value="0">
            </div>
            <div style="width:100%">
              <div class="ctrl-row" style="margin-bottom:5px"><span>艏摇（左 / 右）</span><b class="mono accent" data-v="yaw-val">0.00</b></div>
              <input type="range" class="slider" id="sl-yaw" min="-100" max="100" value="0">
            </div>
            <div class="hint" style="width:100%">摇杆仅在“人工接管”模式下直接输出推力；自动模式下由控制器接管。</div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>推进器布局</h2><div class="spacer"></div><span class="sub">俯视示意</span></div>
          <div class="card-bd" style="display:flex;justify-content:center;align-items:center">
            <svg viewBox="0 0 260 128" style="width:100%;max-width:260px">
              <defs>
                <marker id="ar" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 z" fill="#2fe3c8"/>
                </marker>
              </defs>
              <rect x="62" y="52" width="136" height="12" rx="6" fill="rgba(200,220,215,.16)" stroke="rgba(120,220,210,.4)"/>
              <circle cx="68" cy="58" r="3" fill="#58c6ff"/>
              <text x="68" y="44" fill="#7fa8a8" font-size="7" text-anchor="middle" font-family="monospace">艏</text>
              <g stroke="#2fe3c8" stroke-width="1.2" marker-end="url(#ar)">
                <line x1="66" y1="46" x2="52" y2="26"/>
                <line x1="66" y1="70" x2="52" y2="90"/>
                <line x1="194" y1="46" x2="208" y2="26"/>
                <line x1="194" y1="70" x2="208" y2="90"/>
              </g>
              <text x="44" y="22" fill="#9fc4c2" font-size="7.5" font-family="monospace">T1</text>
              <text x="44" y="98" fill="#9fc4c2" font-size="7.5" font-family="monospace">T2</text>
              <text x="214" y="22" fill="#9fc4c2" font-size="7.5" font-family="monospace">T3</text>
              <text x="214" y="98" fill="#9fc4c2" font-size="7.5" font-family="monospace">T4</text>
              <circle cx="116" cy="34" r="8" fill="none" stroke="#58c6ff" stroke-width="1.1"/>
              <circle cx="144" cy="34" r="8" fill="none" stroke="#58c6ff" stroke-width="1.1"/>
              <path d="M110 34h12M116 28v12" stroke="#58c6ff" stroke-width="1"/>
              <path d="M138 34h12M144 28v12" stroke="#58c6ff" stroke-width="1"/>
              <text x="116" y="18" fill="#9fc4c2" font-size="7.5" text-anchor="middle" font-family="monospace">T5</text>
              <text x="144" y="18" fill="#9fc4c2" font-size="7.5" text-anchor="middle" font-family="monospace">T6</text>
              <line x1="130" y1="88" x2="130" y2="112" stroke="rgba(120,200,200,.35)" stroke-dasharray="3 3"/>
              <text x="134" y="112" fill="#7fa8a8" font-size="7" font-family="monospace">45° 交叉布置</text>
            </svg>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>推力分配</h2><div class="spacer"></div><span class="sub">伪逆分配矩阵 → 6 推进器</span></div>
          <div class="card-bd">
            <div class="cmd-grid">
              <div><label>SURGE</label><i class="bar"><i data-v="cb-surge" style="width:0%"></i></i><b data-v="cv-surge">0.00</b></div>
              <div><label>SWAY</label><i class="bar"><i data-v="cb-sway" style="width:0%"></i></i><b data-v="cv-sway">0.00</b></div>
              <div><label>HEAVE</label><i class="bar"><i data-v="cb-heave" style="width:0%"></i></i><b data-v="cv-heave">0.00</b></div>
              <div><label>ROLL</label><i class="bar"><i data-v="cb-roll" style="width:0%"></i></i><b data-v="cv-roll">0.0</b></div>
              <div><label>PITCH</label><i class="bar"><i data-v="cb-pitch" style="width:0%"></i></i><b data-v="cv-pitch">0.0</b></div>
              <div><label>YAW</label><i class="bar"><i data-v="cb-yaw" style="width:0%"></i></i><b data-v="cv-yaw">0.00</b></div>
            </div>
            <div class="thr-allocation" data-v="thr-alloc"></div>
            <div class="hint">4 台水平推进器与艏线成 45° 交叉布置，两两反向合成横移、同向合成纵向推力、差动产生艏摇；2 台垂向推进器同向产生升沉、差动产生横滚与俯仰力矩。</div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>姿态—位置双闭环</h2><div class="spacer"></div><span class="sub">模糊自整定 PID</span></div>
          <div class="card-bd">
            <div class="loop-grid">
              <div class="loop">
                <div class="l-h"><span>位置环</span><b data-v="l-pos">稳定</b></div>
                <div class="l-v">误差 <span data-v="l-pos-err">0.08</span> m</div>
              </div>
              <div class="loop">
                <div class="l-h"><span>姿态环</span><b data-v="l-att">稳定</b></div>
                <div class="l-v">误差 <span data-v="l-att-err">0.4</span>°</div>
              </div>
              <div class="loop">
                <div class="l-h"><span>深度环</span><b data-v="l-depth">稳定</b></div>
                <div class="l-v">误差 <span data-v="l-depth-err">0.02</span> m</div>
              </div>
              <div class="loop">
                <div class="l-h"><span>避障</span><b data-v="l-obs">监控</b></div>
                <div class="l-v">最小距离 <span data-v="l-obs-d">2.6</span> m</div>
              </div>
            </div>
            <div class="row xs" style="border:none;padding-top:10px">
              <span class="muted">最小安全距离 0.25 m · 局部规划 4 Hz 刷新 · 任一传感器检出即触发</span>
            </div>
          </div>
        </div>

        <div class="card" style="flex:1">
          <div class="card-hd"><h2>实时曲线</h2><div class="spacer"></div><span class="sub">最近 80 采样点</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:8px">
            <div>
              <div class="ctrl-row"><span>深度 / m</span><b class="mono accent" data-v="curve-depth">12.60</b></div>
              <canvas class="spark" id="ctl-depth"></canvas>
            </div>
            <div>
              <div class="ctrl-row"><span>横滚 / °</span><b class="mono accent" data-v="curve-roll">0.4</b></div>
              <canvas class="spark" id="ctl-roll"></canvas>
            </div>
            <div>
              <div class="ctrl-row"><span>航速 / m·s⁻¹</span><b class="mono accent" data-v="curve-speed">0.24</b></div>
              <canvas class="spark" id="ctl-speed"></canvas>
            </div>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>任务与应急</h2><div class="spacer"></div><span class="tag warn" data-v="safety-tag">安全</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button class="btn" id="btn-hover">定点悬停</button>
              <button class="btn" id="btn-resume">恢复巡检</button>
              <button class="btn warnbtn" id="btn-ascend">应急上浮</button>
              <button class="btn danger" id="btn-stop">急停 / 暂停</button>
            </div>
            <div class="divider"></div>
            <div class="row"><span class="k">链路状态</span><span class="v"><span class="tag ok" data-v="link-tag">正常</span></span></div>
            <div class="row"><span class="k">链路质量</span><span class="v"><b data-v="link-q">96</b>% · <b data-v="link-lat">26</b> ms</span></div>
            <div class="row"><span class="k">失联计时</span><span class="v"><b data-v="link-lost">0.0</b> s</span></div>
            <div class="row" style="border:none"><span class="k">剩余电量</span><span class="v"><b data-v="ctl-batt">87.4</b>%</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>载荷与构型</h2></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:10px">
            <div class="ctrl-row"><span>补光灯</span><b class="mono accent" data-v="ctl-light">68%</b></div>
            <input type="range" class="slider" id="sl-light2" min="0" max="100" value="68">
            <div class="ctrl-row"><span>DIVE 图像增强</span><button class="btn sm primary" id="btn-dive">ON</button></div>
            <div class="ctrl-row"><span>声呐 CLAHE</span><button class="btn sm primary" id="btn-clahe">ON</button></div>
            <div class="ctrl-row"><span>变形通过模式</span><button class="btn sm" id="btn-deform2">OFF</button></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>异常演练</h2><div class="spacer"></div><span class="sub">演示</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button class="btn sm ghost" data-sim="link">通信中断</button>
              <button class="btn sm ghost" data-sim="battery">低电量</button>
              <button class="btn sm ghost" data-sim="thruster">推进器失效</button>
              <button class="btn sm ghost" data-sim="sensor">相机失效</button>
              <button class="btn sm ghost" data-sim="turbidity">水质切换</button>
              <button class="btn sm ghost" data-sim="reset">复位仿真</button>
            </div>
            <div class="hint">异常处理按“检测—判定—降级”三步执行，目标 1 s 内进入安全状态，定位跳变不超过 0.3 m。</div>
          </div>
        </div>

        <div class="card" style="flex:1;min-height:150px">
          <div class="card-hd"><h2>操作日志</h2><div class="spacer"></div><a href="#/alarm" class="xs accent" style="text-decoration:none">全部 →</a></div>
          <div class="card-bd flush" style="padding:8px;overflow:auto">
            <div class="alarm-list" data-v="ctl-events" style="max-height:none"></div>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    .hint { font-size:10px;line-height:1.55;color:var(--muted);background:rgba(47,227,200,.05);
      border:1px solid rgba(74,214,204,.12);border-radius:7px;padding:7px 9px; }
    .divider { height:1px;background:rgba(74,214,204,.14);margin:2px 0; }
    .ctrl-row { display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--text-dim); }
    .slider { -webkit-appearance:none;width:100%;height:4px;border-radius:4px;background:rgba(120,200,200,.16);outline:none; }
    .slider::-webkit-slider-thumb { -webkit-appearance:none;width:13px;height:13px;border-radius:50%;background:var(--accent);
      box-shadow:0 0 10px rgba(47,227,200,.7);cursor:pointer;border:2px solid #03201c; }
    .cmd-grid { display:grid;grid-template-columns:1fr 1fr;gap:8px 14px; }
    .cmd-grid > div { display:grid;grid-template-columns:46px 1fr 40px;gap:6px;align-items:center;font-family:var(--mono);font-size:9px;color:var(--muted); }
    .cmd-grid b { text-align:right;color:var(--text);font-size:10px;font-weight:600; }
    .thr-allocation { display:grid;grid-template-columns:repeat(2,1fr);gap:7px;margin:14px 0 12px; }
    .alloc { border:1px solid var(--line);border-radius:7px;padding:6px 8px;background:rgba(6,24,32,.55);font-family:var(--mono);font-size:9px;color:var(--muted); }
    .alloc .a-h { display:flex;justify-content:space-between;color:var(--text-dim);margin-bottom:4px; }
    .alloc .a-v { font-size:12px;color:var(--text); }
    .loop-grid { display:grid;grid-template-columns:1fr 1fr;gap:8px; }
    .loop { border:1px solid var(--line);border-radius:8px;padding:8px;background:rgba(6,24,32,.5); }
    .loop .l-h { display:flex;justify-content:space-between;font-size:10px;color:var(--muted);margin-bottom:4px; }
    .loop .l-h b { color:var(--ok);font-weight:500;font-size:9px; }
    .loop .l-v { font-family:var(--mono);font-size:10px;color:var(--text-dim); }
  `;
  root.appendChild(style);

  const b = new Binder(root);

  /* 模式 */
  bindSeg(root.querySelector('#seg-mode'), (mode) => {
    engine.setMode(mode);
    b.text('mode-hint', mode === 'auto'
      ? '按预设测线自主巡航，避障在线；操作手仅监视。'
      : mode === 'semi'
        ? '人工给定航点或深度修正，机器人自主执行与避障。'
        : '操作手通过摇杆直接操纵，自主避障仍在线。');
    resetStick();
  });

  /* 摇杆 */
  const stick = root.querySelector('#stick');
  const knob = root.querySelector('#knob');
  let dragging = false;
  const apply = (e) => {
    const r = stick.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    knob.style.transform = `translate(${dx * 66}px, ${dy * 66}px)`;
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

  const heave = root.querySelector('#sl-heave');
  const yaw = root.querySelector('#sl-yaw');
  heave.addEventListener('input', () => {
    engine.setManual({ heave: -(heave.value / 100) * 0.3 });
    b.text('heave-val', ((heave.value / 100) * 0.3).toFixed(2));
  });
  heave.addEventListener('change', () => { if (!dragging) { heave.value = 0; engine.setManual({ heave: 0 }); b.text('heave-val', '0.00'); } });
  yaw.addEventListener('input', () => {
    engine.setManual({ yawRate: (yaw.value / 100) * 0.5 });
    b.text('yaw-val', ((yaw.value / 100) * 0.5).toFixed(2));
  });
  yaw.addEventListener('change', () => { yaw.value = 0; engine.setManual({ yawRate: 0 }); b.text('yaw-val', '0.00'); });

  /* 应急 */
  root.querySelector('#btn-hover').addEventListener('click', () => engine.hover());
  root.querySelector('#btn-resume').addEventListener('click', () => engine.resume());
  root.querySelector('#btn-ascend').addEventListener('click', () => engine.ascend());
  const stopBtn = root.querySelector('#btn-stop');
  stopBtn.addEventListener('click', () => {
    engine.state.running = !engine.state.running;
    stopBtn.textContent = engine.state.running ? '急停 / 暂停' : '继续运行';
    stopBtn.classList.toggle('primary', !engine.state.running);
  });

  /* 载荷 */
  const light2 = root.querySelector('#sl-light2');
  light2.addEventListener('input', () => {
    engine.state.camera.lights = +light2.value;
    b.text('ctl-light', `${light2.value}%`);
  });
  const diveBtn = root.querySelector('#btn-dive');
  diveBtn.addEventListener('click', () => {
    engine.state.camera.enhance = !engine.state.camera.enhance;
    diveBtn.textContent = engine.state.camera.enhance ? 'ON' : 'OFF';
    diveBtn.classList.toggle('primary', engine.state.camera.enhance);
  });
  const claheBtn = root.querySelector('#btn-clahe');
  claheBtn.addEventListener('click', () => {
    engine.state.sonar.enhance = !engine.state.sonar.enhance;
    claheBtn.textContent = engine.state.sonar.enhance ? 'ON' : 'OFF';
    claheBtn.classList.toggle('primary', engine.state.sonar.enhance);
  });
  const deformBtn = root.querySelector('#btn-deform2');
  deformBtn.addEventListener('click', () => {
    engine.toggleDeform();
    deformBtn.textContent = engine.state.deform ? 'ON' : 'OFF';
    deformBtn.classList.toggle('primary', engine.state.deform);
  });

  root.querySelectorAll('[data-sim]').forEach((btn) => {
    btn.addEventListener('click', () => engine.simulate(btn.dataset.sim));
  });

  let thrSig = '';
  let logSig = '';
  const cDepth = root.querySelector('#ctl-depth');
  const cRoll = root.querySelector('#ctl-roll');
  const cSpeed = root.querySelector('#ctl-speed');
  const hist = { depth: [], roll: [], speed: [] };
  let lastCurve = 0;
  let lastLog = 0;

  const unsub = engine.subscribe((st) => {
    b.text('ctl-task', st.task);
    b.text('ctl-state', st.task);
    b.text('ctl-row', `${Math.min(st.rowIndex + 1, 5)} / 5`);
    b.text('link-tag', st.link.status);
    b.cls('link-tag', 'danger', st.link.status !== '正常');
    b.text('link-q', st.link.quality.toFixed(0));
    b.text('link-lat', st.link.latency);
    b.text('link-lost', st.link.lostFor.toFixed(1));
    b.text('ctl-batt', st.power.pct.toFixed(1));
    b.text('safety-tag', st.task === '上浮' ? '应急上浮' : st.task === '悬停' ? '悬停保持' : '安全');
    b.cls('safety-tag', 'danger', st.task === '上浮');

    const c = st.cmd;
    const setCmd = (k, v, max, digits = 2) => {
      b.style(`cb-${k}`, 'width', `${Math.min(100, Math.abs(v) / max * 100)}%`);
      b.text(`cv-${k}`, v.toFixed(digits));
    };
    setCmd('surge', c.surge, 0.45);
    setCmd('sway', c.sway, 0.45);
    setCmd('heave', c.heave, 0.3);
    setCmd('roll', st.pose.roll, 8, 1);
    setCmd('pitch', st.pose.pitch, 8, 1);
    setCmd('yaw', c.yawRate, 0.5);

    b.text('l-pos-err', Math.abs(st.env.wallDist - 1.25).toFixed(2));
    b.text('l-att-err', Math.abs(st.pose.roll).toFixed(1));
    b.text('l-depth-err', Math.abs(st.vel.heave * 0.2).toFixed(2));
    b.text('l-obs', st.env.wallDist > CFG.safety.minClearance ? '监控' : '避让');
    b.cls('l-obs', 'warn', st.env.wallDist <= CFG.safety.minClearance);
    b.text('l-obs-d', st.env.wallDist.toFixed(1));
    if (st.sensors.camera.status !== '正常') b.text('l-pos', '降级');
    else b.text('l-pos', '稳定');

    const sig = st.thrusters.map((t) => `${t.thrust}${t.health}`).join(',');
    if (sig !== thrSig) {
      thrSig = sig;
      b.html('thr-alloc', st.thrusters.map((t) => `
        <div class="alloc" style="${t.health === 'fail' ? 'border-color:rgba(255,91,110,.45)' : ''}">
          <div class="a-h"><span>${t.id} · ${t.pos}</span><span>${t.health === 'fail' ? '失效' : `${t.rpm} rpm`}</span></div>
          <div class="a-v">${t.thrust >= 0 ? '+' : ''}${t.thrust.toFixed(2)} kgf</div>
          <div class="bar thin" style="margin-top:5px"><i style="width:${Math.min(100, Math.abs(t.thrust) / 5 * 100)}%"></i></div>
        </div>`).join(''));
    }

    if (document.activeElement !== light2 && Math.round(st.camera.lights) !== +light2.value) light2.value = Math.round(st.camera.lights);

    if (performance.now() - lastCurve > 320) {
      lastCurve = performance.now();
      hist.depth.push(st.pose.depth);
      hist.roll.push(st.pose.roll);
      hist.speed.push(Math.hypot(st.vel.sway, st.vel.surge));
      Object.values(hist).forEach((a) => { if (a.length > 80) a.shift(); });
      b.text('curve-depth', st.pose.depth.toFixed(2));
      b.text('curve-roll', st.pose.roll.toFixed(1));
      b.text('curve-speed', hist.speed[hist.speed.length - 1].toFixed(2));
      sparkline(cDepth, hist.depth, { color: '#2fe3c8', min: 10, max: 20 });
      sparkline(cRoll, hist.roll, { color: '#ffb347', min: -6, max: 6, baseline: true });
      sparkline(cSpeed, hist.speed, { color: '#58c6ff', min: 0, max: 0.5 });
    }

    if (performance.now() - lastLog > 900) {
      lastLog = performance.now();
      const sig = st.events.slice(0, 5).map((e) => e.id).join(',');
      if (sig !== logSig) {
        logSig = sig;
        b.html('ctl-events', st.events.slice(0, 5).map((e) => `
          <div class="alarm ${e.level}">
            <span class="a-time">${e.time}</span>
            <div class="a-body"><div class="a-title">${e.title}</div></div>
          </div>`).join(''));
      }
    }
  });

  return { unmount() { unsub(); } };
}
