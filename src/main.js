import './styles.css';
import { engine, helpers } from './sim/engine.js';
import { Binder } from './ui/helpers.js';
import * as overview from './views/overview.js';
import * as cameraView from './views/camera.js';
import * as sonarView from './views/sonar.js';
import * as robotView from './views/robot.js';
import * as slamView from './views/slam.js';
import * as controlView from './views/control.js';
import * as defectView from './views/defect.js';
import * as alarmView from './views/alarm.js';

const ICONS = {
  overview: `<circle cx="12" cy="12" r="9"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="2.4"/>`,
  camera: `<rect x="3" y="6.5" width="13" height="11" rx="2"/><path d="M16 10.5l4.5-2.5v8L16 13.5"/><circle cx="9.5" cy="12" r="2.4"/>`,
  sonar: `<path d="M3 19a16 16 0 0 1 18 0"/><path d="M6.5 19a10.5 10.5 0 0 1 11 0"/><path d="M10 19a5 5 0 0 1 4 0"/><circle cx="12" cy="19" r="1.2"/>`,
  robot: `<rect x="4" y="9" width="16" height="7" rx="3.5"/><path d="M7 9V7M17 9V7"/><circle cx="8.5" cy="12.5" r="1"/><path d="M4 6.5h6M14 6.5h6"/>`,
  slam: `<path d="M4 19V7l5-3 6 3 5-3v12l-5 3-6-3-5 3z"/><path d="M9 4v12M15 7v12"/>`,
  control: `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4l2.8 2"/><path d="M12 3v2M21 12h-2M12 21v-2M3 12h2"/>`,
  defect: `<path d="M12 3l8 4v6c0 4.2-3.2 7.4-8 8-4.8-.6-8-3.8-8-8V7l8-4z"/><path d="M9 9l2.5 3-1.6 1.4L12.6 17"/>`,
  alarm: `<path d="M12 4l8.5 15H3.5L12 4z"/><path d="M12 9v4.5"/><circle cx="12" cy="16.4" r="0.9"/>`,
};

const NAV = [
  { id: 'overview', label: '总览' },
  { id: 'camera', label: '实景' },
  { id: 'sonar', label: '声呐' },
  { id: 'robot', label: '机体' },
  { id: 'slam', label: '建图' },
  { id: 'control', label: '操控' },
  { id: 'defect', label: '缺陷' },
  { id: 'alarm', label: '告警' },
];

const VIEWS = { overview, camera: cameraView, sonar: sonarView, robot: robotView, slam: slamView, control: controlView, defect: defectView, alarm: alarmView };

const app = document.getElementById('app');
app.innerHTML = `
  <div class="app">
    <div class="brand">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 13c2.4 0 2.4-2 4.8-2S9.2 13 11.6 13s2.4-2 4.8-2 2.4 2 4.8 2"/>
          <path d="M3.5 17.5c2 0 2-1.6 4-1.6s2 1.6 4 1.6 2-1.6 4-1.6 2 1.6 4 1.6"/>
          <circle cx="12" cy="7.5" r="2.4"/>
          <path d="M8.4 9.6 7 12M15.6 9.6 17 12"/>
        </svg>
      </div>
    </div>
    <header class="topbar">
      <div class="title-block">
        <h1>水巡灵眸 · 水下智能检测地面站</h1>
        <span>AQUA-SCAN · UNDERWATER INSPECTION CONSOLE v1.5.3</span>
      </div>
      <div class="mission-chip">
        <i class="dot live"></i>
        <span>任务 <b>WX-2026-1217-03</b> · 澜沧江 3# 泄洪闸门</span>
      </div>
      <div class="topbar-spacer"></div>
      <div class="top-metrics">
        <div class="top-metric"><label>工作模式</label><b data-v="mode">自动巡检</b></div>
        <div class="top-metric"><label>链路</label><b data-v="link">96%</b></div>
        <div class="top-metric"><label>电量</label><b data-v="battery">87.4<small>%</small></b></div>
        <div class="top-metric"><label>深度</label><b data-v="depth">12.60<small>m</small></b></div>
      </div>
      <div class="clock">
        <b data-v="clock">00:00:00</b>
        <div data-v="date">2026-12-17</div>
      </div>
    </header>
    <nav class="rail">
      ${NAV.map((n) => `
        <a class="nav-item" href="#/${n.id}" data-nav="${n.id}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[n.id]}</svg>
          <span>${n.label}</span>
        </a>`).join('')}
    </nav>
    <main class="stage" id="stage"></main>
    <footer class="statusbar">
      <span><i class="dot live" style="display:inline-block;margin-right:5px"></i>仿真链路在线</span>
      <span class="sep">|</span>
      <span>任务计时 <b data-v="elapsed">00:00:00</b></span>
      <span class="sep">|</span>
      <span>浊度 <b data-v="ntu">38</b> NTU · 水温 <b data-v="temp">14.2</b> ℃ · 能见度 <b data-v="vis">0.62</b> m</span>
      <span class="sep">|</span>
      <span>流速 <b data-v="current">0.12</b> m/s</span>
      <span class="sep">|</span>
      <span>渲染 <b data-v="fps">60</b> fps</span>
      <span class="sep">|</span>
      <span>算法版本 <b>WX-GS / DIVE v1.5.3</b></span>
      <span class="sep">|</span>
      <span>数据口径：仿真 + 半实物验证（实景待复测）</span>
    </footer>
  </div>
`;

const stage = document.getElementById('stage');
const binder = new Binder(document.body);

let current = null;
let currentId = null;

function route() {
  const id = (location.hash.replace('#/', '') || 'overview').split('?')[0];
  const view = VIEWS[id] ? id : 'overview';
  if (view === currentId) return;
  if (current && current.unmount) current.unmount();
  stage.innerHTML = '';
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === view));
  current = VIEWS[view].mount(stage) || {};
  currentId = view;
  stage.scrollTop = 0;
}

window.addEventListener('hashchange', route);

const MODE_LABEL = { auto: '自动巡检', semi: '半自动', manual: '人工接管' };
let lastClock = 0;

engine.subscribe((s) => {
  binder.text('mode', MODE_LABEL[s.mode] + (s.task !== '巡检中' ? ` · ${s.task}` : ''));
  binder.text('link', s.link.status === '中断' ? '中断' : `${s.link.quality.toFixed(0)}%`);
  binder.html('battery', `${s.power.pct.toFixed(1)}<small>%</small>`);
  binder.html('depth', `${s.pose.depth.toFixed(2)}<small>m</small>`);
  binder.text('elapsed', helpers.fmtTime(s.t));
  binder.text('ntu', s.water.ntu.toFixed(0));
  binder.text('temp', s.water.temp.toFixed(1));
  binder.text('vis', s.water.vis.toFixed(2));
  binder.text('current', s.water.current.toFixed(2));
  binder.text('fps', s.stats.fps);

  const now = Date.now();
  if (now - lastClock > 500) {
    lastClock = now;
    const d = new Date();
    binder.text('clock', d.toTimeString().slice(0, 8));
    binder.text('date', d.toLocaleDateString('zh-CN'));
  }
});

route();
engine.start();
