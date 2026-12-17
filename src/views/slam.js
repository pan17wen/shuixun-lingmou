/* 建图与定位 */

import { engine, CFG, helpers } from '../sim/engine.js';
import { Binder, sparkline } from '../ui/helpers.js';
import { MapView } from '../render/mapView.js';

export function mount(root) {
  root.innerHTML = `
  <div class="view">
    <div class="grid g-map">
      <div class="card">
        <div class="card-hd">
          <h2>建图与定位</h2>
          <span class="sub">LGP 局部—全局特征 · 因子图紧耦合 · 稀疏定位图 + 稠密占据栅格</span>
          <div class="spacer"></div>
          <span class="tag ok" data-v="map-state">跟踪正常</span>
          <span class="tag">融合帧率 <span data-v="map-hz">15</span> Hz</span>
        </div>
        <div class="card-bd flush">
          <div class="screen" id="map-screen">
            <canvas></canvas>
            <div class="screen-hud">
              <div class="hud-tl">
                <span>ATLANTIS-SLAM</span>
                <span data-v="map-traj-len">0 m</span>
              </div>
              <div class="hud-tr">
                <span>ATE <b data-v="map-ate">7.0</b> cm</span>
              </div>
              <div class="hud-bl">
                <div>关键帧 <b data-v="map-kf">0</b> · 特征点 <b data-v="map-feat">640</b></div>
                <div>闭环 <b data-v="map-loop">0</b> 次 · 置信度 <b data-v="map-conf">0.94</b></div>
              </div>
              <div class="hud-br">
                <div>X <b data-v="map-x">-15.0</b> m · Y <b data-v="map-y">10.8</b> m</div>
                <div>YAW <b data-v="map-yaw">90</b>° · DEPTH <b data-v="map-depth">12.6</b> m</div>
              </div>
              <div class="corner tl"></div><div class="corner tr"></div>
              <div class="corner bl"></div><div class="corner br"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>定位精度</h2><div class="spacer"></div><span class="sub">相对轨迹口径</span></div>
          <div class="card-bd">
            <div class="kpi-row" style="grid-template-columns:1fr 1fr">
              <div class="kpi"><label>轨迹 ATE</label><div class="val"><span data-v="k-ate">7.0</span><small>cm</small></div><div class="foot">目标 ≤10 cm（开阔）</div></div>
              <div class="kpi"><label>全轨一致性</label><div class="val"><span data-v="k-cons">0.041</span><small>m</small></div><div class="foot">目标 ≤0.05 m</div></div>
            </div>
            <canvas class="spark" id="spark-ate" style="margin-top:10px"></canvas>
            <div class="row xs" style="border:none;padding:2px 0 0"><span class="muted">最近 80 个采样点 ATE 变化</span><span class="v"><b data-v="k-loop">96</b>% 闭环成功率</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>图层</h2></div>
          <div class="card-bd">
            <div class="layer-row"><span>稠密占据栅格</span><button class="btn sm primary" data-layer="occupancy">ON</button></div>
            <div class="layer-row"><span>稀疏特征图</span><button class="btn sm primary" data-layer="features">ON</button></div>
            <div class="layer-row"><span>覆盖扫描带</span><button class="btn sm primary" data-layer="coverage">ON</button></div>
            <div class="layer-row"><span>历史航迹</span><button class="btn sm primary" data-layer="trajectory">ON</button></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>多源贡献</h2><div class="spacer"></div><span class="sub">自适应权重</span></div>
          <div class="card-bd">
            <div class="contrib">
              <div><span>双目视觉</span><i class="bar"><i data-v="bar-vis" style="width:62%"></i></i><b data-v="c-vis">0.62</b></div>
              <div><span>光纤惯导</span><i class="bar"><i data-v="bar-fog" style="width:24%"></i></i><b data-v="c-fog">0.24</b></div>
              <div><span>DVL</span><i class="bar"><i data-v="bar-dvl" style="width:10%"></i></i><b data-v="c-dvl">0.10</b></div>
              <div><span>前视声呐</span><i class="bar"><i data-v="bar-son" style="width:4%"></i></i><b data-v="c-son">0.04</b></div>
            </div>
            <div class="row xs" style="border:none;padding-bottom:0"><span class="muted">清水提高视觉权重，浑浊提高惯导 / DVL 权重</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>特征跟踪</h2><div class="spacer"></div><span class="tag" data-v="feat-tag">640 点</span></div>
          <div class="card-bd">
            <canvas class="spark" id="spark-feat" style="height:44px"></canvas>
            <div class="row"><span class="k">60 NTU 光学特征</span><span class="v">640 → <b class="warn" data-v="feat-drop">210</b></span></div>
            <div class="row" style="border:none"><span class="k">同工况声呐点</span><span class="v"><b class="accent">735</b> 点可用</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    #map-screen { height:100%;min-height:380px; }
    .layer-row { display:flex;align-items:center;justify-content:space-between;padding:5px 0;font-size:11px;color:var(--text-dim);border-bottom:1px dashed rgba(74,214,204,.1); }
    .layer-row:last-child { border-bottom:none; }
    .contrib { display:flex;flex-direction:column;gap:8px; }
    .contrib > div { display:grid;grid-template-columns:66px 1fr 38px;gap:8px;align-items:center;font-size:10px;color:var(--muted);font-family:var(--mono); }
    .contrib .bar { height:5px; }
    .contrib b { text-align:right;color:var(--text);font-weight:600; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  const canvas = root.querySelector('#map-screen canvas');
  const view = new MapView(canvas);
  const ro = new ResizeObserver(() => view.resize());
  ro.observe(canvas.parentElement);

  root.querySelectorAll('[data-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.layer;
      view.opts[key] = !view.opts[key];
      btn.textContent = view.opts[key] ? 'ON' : 'OFF';
      btn.classList.toggle('primary', view.opts[key]);
    });
  });

  const sparkAte = root.querySelector('#spark-ate');
  const sparkFeat = root.querySelector('#spark-feat');
  let lastSpark = 0;
  let trajLen = 0;

  const unsub = engine.subscribe((st, dt) => {
    view.render(st, dt);
    b.text('map-ate', st.slam.ate.toFixed(1));
    b.text('map-x', st.pose.x.toFixed(1));
    b.text('map-y', st.pose.y.toFixed(2));
    b.text('map-yaw', st.pose.yaw.toFixed(0));
    b.text('map-depth', st.pose.depth.toFixed(1));
    b.text('map-kf', st.slam.frames);
    b.text('map-feat', st.slam.features);
    b.text('map-loop', st.slam.loopClosures);
    b.text('map-conf', st.slam.confidence.toFixed(2));
    b.text('map-hz', Math.min(18, Math.max(13, 15 + Math.round(Math.sin(st.t / 6) * 2))));
    b.text('k-ate', st.slam.ate.toFixed(1));
    b.text('k-cons', st.slam.consistency.toFixed(3));
    b.text('feat-tag', `${st.slam.features} 点`);
    b.text('feat-drop', Math.round(st.slam.features * 0.33));

    if (st.slam.traj.length > 1) {
      const last = st.slam.traj[st.slam.traj.length - 1];
      const prev = st.slam.traj[st.slam.traj.length - 2];
      trajLen += Math.hypot(last.x - prev.x, last.y - prev.y);
      b.text('map-traj-len', `${trajLen.toFixed(1)} m`);
    }

    const o = Math.round(st.fusion.optical * 100);
    const fog = Math.round((100 - o) * 0.6);
    const dvl = Math.round((100 - o) * 0.28);
    const son = 100 - o - fog - dvl;
    b.style('bar-vis', 'width', `${o}%`);
    b.style('bar-fog', 'width', `${fog}%`);
    b.style('bar-dvl', 'width', `${dvl}%`);
    b.style('bar-son', 'width', `${son}%`);
    b.text('c-vis', (o / 100).toFixed(2));
    b.text('c-fog', (fog / 100).toFixed(2));
    b.text('c-dvl', (dvl / 100).toFixed(2));
    b.text('c-son', (son / 100).toFixed(2));

    if (performance.now() - lastSpark > 420) {
      lastSpark = performance.now();
      sparkline(sparkAte, st.history.ate.map((v) => v * 100), { color: '#2fe3c8', min: 0, max: 12, baseline: true });
      sparkline(sparkFeat, st.history.features, { color: '#58c6ff', min: 120, max: 780, baseline: true });
    }
  });

  return { unmount() { unsub(); ro.disconnect(); } };
}
