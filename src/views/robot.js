/* 机器人状态：七节六关节三维模型 + 六自由度 + 推进器 */

import { engine, CFG } from '../sim/engine.js';
import { Binder } from '../ui/helpers.js';
import { RobotScene } from '../render/robotScene.js';

export function mount(root) {
  root.innerHTML = `
  <div class="view">
    <div class="grid g-robot">
      <div class="card">
        <div class="card-hd">
          <h2>机体三维状态</h2>
          <span class="sub">七节六关节串列 · 六自由度全驱动 · 全长 1.70 m</span>
          <div class="spacer"></div>
          <span class="tag ok" data-v="rb-mode">自动巡检</span>
        </div>
        <div class="card-bd flush">
          <div class="viewport-3d" id="rb-view">
            <canvas></canvas>
            <div class="screen-hud">
              <div class="hud-tl">
                <span>姿态 <b data-v="rb-hud-att">R0.4 P-0.6 Y90</b></span>
              </div>
              <div class="hud-tr">
                <span>深度 <b data-v="rb-hud-depth">12.60</b> m</span>
              </div>
              <div class="hud-bl">
                <div>关节 <b data-v="rb-hud-joints">J1 +0.0 · J2 +0.0 · J3 +0.0</b></div>
                <div>构型 <b data-v="rb-hud-form">串列巡航</b></div>
              </div>
              <div class="corner tl"></div><div class="corner tr"></div>
              <div class="corner bl"></div><div class="corner br"></div>
            </div>
            <div class="vp-tools">
              <div class="seg" id="seg-view">
                <button data-seg="free" class="active">自由</button>
                <button data-seg="top">俯视</button>
                <button data-seg="side">侧视</button>
                <button data-seg="close">近景</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>六自由度位姿</h2><div class="spacer"></div><span class="sub">状态估计输出</span></div>
          <div class="card-bd">
            <div class="dof6">
              <div><label>纵荡 velocity</label><b data-v="d-surge">0.02</b><small>m/s</small></div>
              <div><label>横荡 sway</label><b data-v="d-sway">-0.24</b><small>m/s</small></div>
              <div><label>升沉 heave</label><b data-v="d-heave">0.00</b><small>m/s</small></div>
              <div><label>横滚 roll</label><b data-v="d-roll">0.4</b><small>°</small></div>
              <div><label>俯仰 pitch</label><b data-v="d-pitch">-0.6</b><small>°</small></div>
              <div><label>艏向 yaw</label><b data-v="d-yaw">90.0</b><small>°</small></div>
            </div>
            <div class="row" style="border:none;margin-top:6px">
              <span class="k">艏摇角速度</span><span class="v"><b data-v="d-yawrate">0.00</b><small>°/s</small></span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd">
            <h2>六关节状态</h2>
            <div class="spacer"></div>
            <button class="btn sm" id="btn-deform">变形通过</button>
          </div>
          <div class="card-bd">
            <div class="joint-detail" data-v="joint-detail"></div>
            <div class="row xs" style="border:none;padding-bottom:0">
              <span class="muted">单轴俯仰 ±30°（限用 ±25°）· 仅变形与形状观测，不产生推进力</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>推进器</h2><div class="spacer"></div><span class="sub">4 水平 45° + 2 垂向</span></div>
          <div class="card-bd tight">
            <div class="thruster-grid" data-v="thrusters"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>导航传感器</h2><div class="spacer"></div><span class="tag ok">组合导航</span></div>
          <div class="card-bd">
            <div class="row"><span class="k">光纤惯导</span><span class="v">200 Hz · 零偏 <b data-v="fog-bias">0.032</b> °/h</span></div>
            <div class="row"><span class="k">DVL</span><span class="v"><b data-v="dvl-vel">0.21</b> m/s · 离底 <b data-v="dvl-alt">9.0</b> m</span></div>
            <div class="row"><span class="k">深度计</span><span class="v"><b data-v="depth-v">12.60</b> m · <b data-v="depth-p">12.8</b> bar</span></div>
            <div class="row"><span class="k">SINS/DVL</span><span class="v">SE(3) 紧耦合 · 收敛</span></div>
            <div class="row" style="border:none"><span class="k">定位 ATE</span><span class="v"><b data-v="rb-ate">7.0</b> cm</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>整机参数</h2></div>
          <div class="card-bd tight">
            <table class="tbl">
              <tbody>
                <tr><td class="name">构型</td><td>七节六关节串列</td></tr>
                <tr><td class="name">全长 / 节径</td><td>1.70 m / φ90 mm</td></tr>
                <tr><td class="name">空气中重量</td><td>≤20 kg</td></tr>
                <tr><td class="name">最小通过直径</td><td>0.30 m（仿真 0.40 m）</td></tr>
                <tr><td class="name">航速</td><td>0.15–0.45 m/s</td></tr>
                <tr><td class="name">续航</td><td>3.9 h（装声呐）</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    .dof6 { display:grid;grid-template-columns:1fr 1fr;gap:9px 12px; }
    .dof6 > div { display:flex;flex-direction:column;gap:1px; }
    .dof6 label { font-size:9px;color:var(--muted);letter-spacing:.3px; }
    .dof6 b { font-family:var(--mono);font-size:15px;font-weight:600;color:var(--text); }
    .dof6 small { font-family:var(--mono);font-size:8px;color:var(--muted); }
    .joint-detail { display:flex;flex-direction:column;gap:9px; }
    .jd { display:grid;grid-template-columns:30px 1fr 46px;gap:8px;align-items:center;font-family:var(--mono);font-size:10px; }
    .jd .jn { color:var(--accent); }
    .jd .jt { font-size:8px;color:var(--muted); }
    .jd .jv { text-align:right;color:var(--text); }
    .jd .jr { height:5px;border-radius:4px;background:rgba(120,200,200,.12);position:relative;overflow:hidden; }
    .jd .jr i { position:absolute;top:0;bottom:0;border-radius:4px;background:linear-gradient(90deg,rgba(47,227,200,.6),var(--accent)); }
    #rb-view { height:100%;min-height:380px; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  const canvas = root.querySelector('#rb-view canvas');
  const scene = new RobotScene(canvas);
  const ro = new ResizeObserver(() => scene.resize());
  ro.observe(canvas.parentElement);

  root.querySelector('#seg-view').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-seg]');
    if (!btn) return;
    root.querySelectorAll('#seg-view button').forEach((x) => x.classList.toggle('active', x === btn));
    scene.setView(btn.dataset.seg);
  });

  const deformBtn = root.querySelector('#btn-deform');
  deformBtn.addEventListener('click', () => {
    engine.toggleDeform();
    deformBtn.classList.toggle('primary', engine.state.deform);
    deformBtn.textContent = engine.state.deform ? '恢复串列' : '变形通过';
  });

  let jointSig = '';
  let thrSig = '';
  const unsub = engine.subscribe((st, dt) => {
    scene.render(st, dt);

    b.text('rb-mode', st.mode === 'auto' ? '自动巡检' : st.mode === 'semi' ? '半自动' : '人工接管');
    b.text('rb-hud-att', `R${st.pose.roll.toFixed(1)} P${st.pose.pitch.toFixed(1)} Y${st.pose.yaw.toFixed(0)}`);
    b.text('rb-hud-depth', st.pose.depth.toFixed(2));
    b.text('rb-hud-form', st.deform ? '变形通过（S 形）' : '串列巡航');
    b.text('rb-ate', st.slam.ate.toFixed(1));

    b.text('d-surge', st.vel.surge.toFixed(2));
    b.text('d-sway', st.vel.sway.toFixed(2));
    b.text('d-heave', st.vel.heave.toFixed(2));
    b.text('d-roll', st.pose.roll.toFixed(1));
    b.text('d-pitch', st.pose.pitch.toFixed(1));
    b.text('d-yaw', st.pose.yaw.toFixed(1));
    b.text('d-yawrate', (st.vel.yawRate * 57.3).toFixed(1));

    const sig = st.joints.map((j) => `${j.angle.toFixed(1)}${j.torque}${j.temp.toFixed(1)}`).join('|');
    if (sig !== jointSig) {
      jointSig = sig;
      b.text('rb-hud-joints', st.joints.slice(0, 3).map((j, i) => `J${i + 1} ${j.angle >= 0 ? '+' : ''}${j.angle.toFixed(1)}`).join(' · '));
      b.html('joint-detail', st.joints.map((j, i) => {
        const pct = Math.abs(j.angle) / CFG.body.jointOper * 50;
        const left = j.angle >= 0 ? 50 : 50 - pct;
        return `<div class="jd">
          <span class="jn">J${i + 1}</span>
          <span><span class="jt">目标 ${j.target >= 0 ? '+' : ''}${j.target.toFixed(1)}° · 扭矩 ${j.torque} N·m · ${j.temp.toFixed(1)}℃</span>
            <span class="jr" style="display:block;margin-top:3px"><i style="left:${left}%;width:${pct}%"></i></span></span>
          <span class="jv">${j.angle >= 0 ? '+' : ''}${j.angle.toFixed(1)}°</span>
        </div>`;
      }).join(''));
    }

    const tSig = st.thrusters.map((t) => `${t.thrust}${t.health}`).join(',');
    if (tSig !== thrSig) {
      thrSig = tSig;
      b.html('thrusters', st.thrusters.map((t) => `
        <div class="thr ${t.health === 'fail' ? 'fail' : ''}">
          <div class="t-h"><span>${t.id}</span><span>${t.health === 'fail' ? '失效' : `${t.rpm} rpm`}</span></div>
          <div class="t-v">${t.thrust.toFixed(1)}<small> kgf</small></div>
          <div class="bar thin" style="margin-top:5px"><i style="width:${Math.min(100, Math.abs(t.thrust) / 5 * 100)}%"></i></div>
          <div class="t-h" style="margin-top:4px;margin-bottom:0"><span>${t.pos}</span><span>${t.amp.toFixed(1)} A</span></div>
        </div>`).join(''));
    }

    b.text('fog-bias', st.sensors.fog.bias.toFixed(3));
    b.text('dvl-vel', st.sensors.dvl.vel.toFixed(2));
    b.text('dvl-alt', st.sensors.dvl.altitude.toFixed(1));
    b.text('depth-v', st.sensors.depth.value.toFixed(2));
    b.text('depth-p', st.sensors.depth.pres.toFixed(1));
  });

  return { unmount() { unsub(); ro.disconnect(); scene.renderer.dispose(); } };
}
