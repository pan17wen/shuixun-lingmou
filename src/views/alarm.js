/* 告警与应急预案 */

import { engine, CFG } from '../sim/engine.js';
import { Binder } from '../ui/helpers.js';

const RUNBOOK = [
  {
    key: 'link', title: '通信中断', color: 'warn',
    rule: '链路超时 5 s 判为中断 → 原地悬停保持并尝试重连；30 s 仍无链路按原航线上浮；中断前处于狭窄段时先退出至开阔水域。',
    target: '1 s 内进入安全状态 · 定位跳变 ≤0.3 m',
  },
  {
    key: 'battery', title: '电量不足', color: 'warn',
    rule: '剩余 20% 触发返航；剩余 10% 强制上浮并关闭非必要负载；阈值按任务剖面标定。',
    target: '返航 / 上浮自动执行',
  },
  {
    key: 'thruster', title: '单台推进器失效', color: 'danger',
    rule: '转速/电流反馈 + 加速度计残差 + DVL 速度残差联合判定；切换带约束推力分配（优先保纵向、升沉与艏摇），降速至 0.2 m/s。',
    target: '横移不可保时退化为欠驱动模式',
  },
  {
    key: 'sensor', title: '传感器失效', color: 'danger',
    rule: '视觉失效切至声呐与 DVL 主导，仅保留“仅声呐”标记目标；DVL 失锁切航位推算并抬升离底；惯导失效不具备继续作业条件，按上浮程序退出。',
    target: '降级后仍保持可追溯记录',
  },
  {
    key: 'obstacle', title: '实时避障', color: 'ok',
    rule: '障碍进入 0.25 m 响应距离即触发局部避让，4 Hz 局部重规划，任一传感器检出即触发，仿真避障成功率 96%。',
    target: '避障属自主决策层，不计入降级',
  },
];

export function mount(root) {
  root.innerHTML = `
  <div class="view">
    <div class="grid g-alarm">
      <div class="col">
        <div class="kpi-row" style="grid-template-columns:repeat(4,1fr)">
          <div class="kpi"><label>事件总数</label><div class="val" data-v="cnt-all">0</div><div class="foot">本次任务</div></div>
          <div class="kpi"><label>告警</label><div class="val warn" data-v="cnt-warn">0</div><div class="foot">需关注</div></div>
          <div class="kpi"><label>严重</label><div class="val danger" data-v="cnt-crit">0</div><div class="foot">已自动降级</div></div>
          <div class="kpi"><label>安全状态</label><div class="val ok" data-v="cnt-safe">正常</div><div class="foot">检测—判定—降级</div></div>
        </div>

        <div class="card" style="flex:1;min-height:340px">
          <div class="card-hd">
            <h2>事件流</h2>
            <div class="spacer"></div>
            <div class="seg" id="seg-filter">
              <button data-seg="all" class="active">全部</button>
              <button data-seg="warn">告警</button>
              <button data-seg="crit">严重</button>
            </div>
          </div>
          <div class="card-bd flush" style="padding:8px;overflow:auto">
            <div class="alarm-list" data-v="alarms" style="max-height:none"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>异常演练</h2><div class="spacer"></div><span class="sub">一键注入故障，验证降级链路</span></div>
          <div class="card-bd" style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn sm ghost" data-sim="link">通信中断 / 恢复</button>
            <button class="btn sm ghost" data-sim="battery">电量降至 19%</button>
            <button class="btn sm ghost" data-sim="thruster">推进器失效</button>
            <button class="btn sm ghost" data-sim="sensor">相机失效 / 恢复</button>
            <button class="btn sm ghost" data-sim="turbidity">水质工况切换</button>
          </div>
        </div>
      </div>

      <div class="col scroll-y">
        <div class="card">
          <div class="card-hd"><h2>子系统健康</h2><div class="spacer"></div><span class="tag ok" data-v="health-tag">全部在线</span></div>
          <div class="card-bd">
            <div class="subsys" data-v="subsys"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h2>应急预案</h2><div class="spacer"></div><span class="sub">检测—判定—降级</span></div>
          <div class="card-bd" style="display:flex;flex-direction:column;gap:10px">
            ${RUNBOOK.map((r) => `
              <div class="runbook">
                <div class="rb-h"><span class="tag ${r.color}">${r.title}</span><span class="xs muted">${r.target}</span></div>
                <div class="rb-b">${r.rule}</div>
              </div>`).join('')}
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style');
  style.textContent = `
    .runbook { border:1px solid var(--line);border-radius:8px;padding:9px 10px;background:rgba(6,24,32,.5); }
    .rb-h { display:flex;align-items:center;gap:8px;margin-bottom:5px; }
    .rb-h .xs { margin-left:auto;text-align:right; }
    .rb-b { font-size:10.5px;line-height:1.6;color:var(--text-dim); }
    .subsys .item .h span:last-child { font-family:var(--mono);font-size:9px; }
  `;
  root.appendChild(style);

  const b = new Binder(root);
  let filter = 'all';

  root.querySelector('#seg-filter').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-seg]');
    if (!btn) return;
    root.querySelectorAll('#seg-filter button').forEach((x) => x.classList.toggle('active', x === btn));
    filter = btn.dataset.seg;
    render(engine.state);
  });

  root.querySelectorAll('[data-sim]').forEach((btn) => {
    btn.addEventListener('click', () => engine.simulate(btn.dataset.sim));
  });

  let sig = '';
  function render(st) {
    const events = st.events.filter((e) => filter === 'all' || e.level === filter);
    const s2 = events.slice(0, 40).map((e) => e.id).join(',') + filter;
    if (s2 !== sig) {
      sig = s2;
      b.html('alarms', events.slice(0, 40).map((e) => `
        <div class="alarm ${e.level}">
          <span class="a-time">${e.time}</span>
          <div class="a-body">
            <div class="a-title">${e.title}</div>
            <div class="a-detail">${e.detail}</div>
          </div>
        </div>`).join('') || '<div class="muted xs" style="padding:14px">暂无事件</div>');
    }

    const warn = st.events.filter((e) => e.level === 'warn').length;
    const crit = st.events.filter((e) => e.level === 'crit').length;
    b.text('cnt-all', st.events.length);
    b.text('cnt-warn', warn);
    b.text('cnt-crit', crit);
    b.text('cnt-safe', st.task === '上浮' ? '应急上浮' : crit > 0 ? '降级运行' : '正常');
    b.cls('cnt-safe', 'danger', st.task === '上浮');
    b.cls('cnt-safe', 'warn', crit > 0 && st.task !== '上浮');

    const cam = st.sensors.camera.status === '正常';
    const link = st.link.status === '正常';
    const thr = st.thrusters.filter((t) => t.health === 'ok').length;
    const health = [
      { n: '导航 / FOG', v: st.sensors.fog.status, ok: st.sensors.fog.status === '正常', x: '200 Hz' },
      { n: 'DVL', v: st.sensors.dvl.status, ok: st.sensors.dvl.status === '底锁', x: `${st.sensors.dvl.altitude.toFixed(1)} m` },
      { n: '光学载荷', v: st.sensors.camera.status, ok: cam, x: `${st.water.vis.toFixed(2)} m` },
      { n: '声呐', v: st.sensors.sonar.status, ok: true, x: '10 Hz' },
      { n: '通信链路', v: link ? '正常' : '中断', ok: link, x: link ? `${st.link.latency} ms` : '重连中' },
      { n: '推进系统', v: `${thr}/6 在线`, ok: thr === 6, x: `${st.power.current.toFixed(1)} A` },
      { n: '能源', v: `${st.power.pct.toFixed(1)}%`, ok: st.power.pct > CFG.power.returnPct, x: `${st.power.voltage.toFixed(1)} V` },
      { n: '算力', v: '融合 15 Hz', ok: true, x: 'Orin Nano' },
    ];
    b.text('health-tag', health.every((h) => h.ok) ? '全部在线' : '降级运行');
    b.cls('health-tag', 'warn', !health.every((h) => h.ok));
    b.html('subsys', health.map((h) => `
      <div class="item">
        <div class="h"><span>${h.n}</span><span style="color:${h.ok ? 'var(--ok)' : 'var(--warn)'}">${h.v}</span></div>
        <div class="n">${h.x}</div>
      </div>`).join(''));
  }

  const unsub = engine.subscribe((st) => render(st));

  return { unmount() { unsub(); } };
}
