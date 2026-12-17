/* 声呐检测 */

import { engine, DEFECT_TYPES, CFG } from '../sim/engine.js';
import { Binder } from '../ui/helpers.js';
import { SonarView } from '../render/sonarView.js';

export function mount(root) {
  root.innerHTML = `
  <div class="view">
    <div class="grid g-sonar">
      <div class="card">
        <div class="card-hd">
          <h2>声呐检测</h2>
          <span class="sub">M1200D 前视成像声呐 · 1200 kHz · 512 波束 · 10 Hz</span>
          <div class="spacer"></div>
          <span class="tag ok" data-v="so-state">在线</span>
          <span class="tag" data-v="so-enh">CLAHE 增强 ON</span>
        </div>
        <div class="card-bd flush">
          <div class="screen" id="so-screen">
            <canvas></canvas>
            <div class="screen-hud">
              <div class="hud-tl">
                <span class="rec" style="color:#ffb347">SONAR</span>
                <span data-v="so-freq">1200 kHz</span>
              </div>
              <div class="hud-tr"><span data-v="so-tracks">0 目标</span></div>
              <div class="hud-bl">
                <div>RANGE <b data-v="so-range">22</b> m · GAIN <b data-v="so-gain">62</b></div>
                <div>BEAM 512 · RES 2.4 mm · 0.23°</div>
              </div>
              <div class="hud-br">
                <div>HDG <b data-v="so-hdg">090</b>° · PITCH 0°</div>
                <div>FUSION 声呐权重 <b data-v="so-weight">0.38</b></div>
              </div>
              <div class="corner tl"></div><div class="corner tr"></div>
              <div class="corner bl"></div><div class="corner br"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>声呐控制</h2><div class="spacer"></div><span class="sub">现场固定 10 Hz</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:12px">
            <div class="ctrl-row"><span>量程</span>
              <div class="seg" id="seg-range">
                <button data-seg="5">5 m</button>
                <button data-seg="10" class="active">10 m</button>
                <button data-seg="22">22 m</button>
              </div>
            </div>
            <div>
              <div class="ctrl-row" style="margin-bottom:6px"><span>增益</span><b class="mono accent" data-v="gain-val">62</b></div>
              <input type="range" class="slider" id="sl-gain" min="20" max="100" value="62">
            </div>
            <div class="ctrl-row"><span>对比度增强</span><button class="btn sm primary" id="btn-so-enh">CLAHE ON</button></div>
            <div class="ctrl-row"><span>目标标注</span><button class="btn sm primary" id="btn-so-targets">显示</button></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>目标跟踪</h2><div class="spacer"></div><span class="tag" data-v="track-count">0</span></div>
          <div class="card-bd flush" style="max-height:236px;overflow:auto">
            <table class="tbl">
              <thead><tr><th>目标</th><th>方位</th><th>距离</th><th>置信</th></tr></thead>
              <tbody data-v="track-body">
                <tr><td colspan="4" class="muted">暂无回波目标</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>检测性能</h2><div class="spacer"></div><span class="sub">仿真 N=5</span></div>
          <div class="card-bd tight">
            <table class="tbl">
              <thead><tr><th>工况</th><th>方案</th><th>准确</th><th>召回</th></tr></thead>
              <tbody>
                <tr><td class="name">清水</td><td>光学单源</td><td>96.7</td><td>88.2</td></tr>
                <tr><td class="name">清水</td><td>声呐单源</td><td>89.4</td><td>74.6</td></tr>
                <tr><td class="name">清水</td><td>光声融合</td><td class="accent">97.1</td><td class="accent">89.4</td></tr>
                <tr><td class="name">浑浊</td><td>光学单源</td><td class="warn">88.3</td><td class="warn">71.9</td></tr>
                <tr><td class="name">浑浊</td><td>声呐单源</td><td>91.2</td><td>78.4</td></tr>
                <tr><td class="name">浑浊</td><td>光声融合</td><td class="accent">96.4</td><td class="accent">87.6</td></tr>
              </tbody>
            </table>
            <div class="row xs" style="border:none;padding-bottom:0"><span class="muted">清水 NTU≈5 / 浑浊 NTU≈45；浑浊下声呐支路维持检测不中断</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>光声融合判据</h2></div>
          <div class="card-bd">
            <div class="row"><span class="k">视觉有效视距</span><span class="v"><b data-v="f-vis">0.62</b><small>m</small></span></div>
            <div class="row"><span class="k">贴壁距离</span><span class="v"><b data-v="f-dist">1.25</b><small>m</small></span></div>
            <div class="row"><span class="k">切换判据</span><span class="v xs">对比度 &lt; 阈值 / 视距 &lt; 0.5 m</span></div>
            <div class="row" style="border:none"><span class="k">当前主导</span><span class="v"><span class="tag ok" data-v="f-lead">光学</span></span></div>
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
    #so-screen { height:100%;min-height:360px; }
    #so-screen canvas { background:#02101a; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  const canvas = root.querySelector('#so-screen canvas');
  const view = new SonarView(canvas, engine.state);
  const ro = new ResizeObserver(() => view.resize());
  ro.observe(canvas.parentElement);

  const enhBtn = root.querySelector('#btn-so-enh');
  enhBtn.addEventListener('click', () => {
    engine.state.sonar.enhance = !engine.state.sonar.enhance;
    enhBtn.textContent = engine.state.sonar.enhance ? 'CLAHE ON' : 'CLAHE OFF';
    enhBtn.classList.toggle('primary', engine.state.sonar.enhance);
    view.dirty = true;
  });

  const tBtn = root.querySelector('#btn-so-targets');
  tBtn.addEventListener('click', () => {
    view.opts.targets = !view.opts.targets;
    tBtn.textContent = view.opts.targets ? '显示' : '隐藏';
    tBtn.classList.toggle('primary', view.opts.targets);
  });

  const gain = root.querySelector('#sl-gain');
  gain.addEventListener('input', () => {
    engine.state.sonar.gain = +gain.value;
    b.text('gain-val', gain.value);
    view.dirty = true;
  });

  root.querySelector('#seg-range').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-seg]');
    if (!btn) return;
    root.querySelectorAll('#seg-range button').forEach((x) => x.classList.toggle('active', x === btn));
    engine.state.sonar.maxRange = +btn.dataset.seg;
    view.dirty = true;
  });

  let trackSig = '';
  const unsub = engine.subscribe((st, dt) => {
    view.render(st, dt);
    b.text('so-tracks', `${st.sonar.targets.length} 目标`);
    b.text('so-range', st.sonar.maxRange);
    b.text('so-gain', st.sonar.gain);
    b.text('so-hdg', String(Math.round((st.pose.yaw + 360) % 360)).padStart(3, '0'));
    b.text('so-weight', st.fusion.acoustic.toFixed(2));
    b.text('so-enh', st.sonar.enhance ? 'CLAHE 增强 ON' : 'CLAHE 增强 OFF');
    b.cls('so-enh', 'ok', st.sonar.enhance);
    b.text('f-vis', st.water.vis.toFixed(2));
    b.text('f-dist', st.env.wallDist.toFixed(2));
    b.text('f-lead', st.fusion.optical >= 0.5 ? '光学主导' : '声呐主导');
    b.cls('f-lead', 'warn', st.fusion.optical < 0.5);
    b.text('track-count', `${st.sonar.targets.length} 个`);

    const sig = st.sonar.targets.map((t) => `${t.id}${t.bearing}${t.range}`).join(',');
    if (sig !== trackSig) {
      trackSig = sig;
      b.html('track-body', st.sonar.targets.map((t) => {
        const isD = t.kind === 'defect';
        const name = isD ? `${DEFECT_TYPES[t.type].name} ${t.id}` : t.label;
        const color = isD ? DEFECT_TYPES[t.type].color : '#ffb347';
        return `<tr>
          <td class="name" style="color:${color}">${name}</td>
          <td>${t.bearing >= 0 ? '+' : ''}${t.bearing.toFixed(1)}°</td>
          <td>${t.range.toFixed(1)} m</td>
          <td>${(t.conf * 100).toFixed(0)}%</td>
        </tr>`;
      }).join('') || '<tr><td colspan="4" class="muted">暂无回波目标</td></tr>');
    }
  });

  return { unmount() { unsub(); ro.disconnect(); } };
}
