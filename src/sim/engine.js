/* ============================================================
   仿真引擎：六自由度运动、推进器分配、能源、水质、声呐、SLAM
   参数口径对齐《水巡灵眸》技术文档
   ============================================================ */

export const CFG = {
  body: {
    length: 1.7, sections: 7, joints: 6, diameter: 0.09,
    weightAir: 20, minPass: 0.30, jointLimit: 30, jointOper: 25,
    speedMin: 0.15, speedMax: 0.45, enduranceBattery: 3.9, coverageRate: 260,
  },
  camera: { resW: 1920, resH: 1080, fps: 30, fov: 90, baseline: 42, luxMin: 0.01, lightLm: 4000 },
  sonar: { freq: 1200, rangeMin: 0.1, rangeMax: 50, resMm: 2.4, beams: 512, fov: 120, rate: 10, angular: 0.23 },
  nav: { fogHz: 200, fogBias: 0.05, arw: 0.012, dvlFreq: 600, dvlAcc: 0.3, depthRange: 100, depthAcc: 0.1 },
  power: { capacityWh: 2600, avgW: 650, returnPct: 20, forcePct: 10 },
  safety: { minClearance: 0.25, replanHz: 4, linkTimeout: 5, linkAscend: 30 },
  metrics: { accuracy: 96.7, recall: 88.2, map50: 85.5, ateOpen: 0.07, atePipe: 0.08, consistency: 0.041, reconErr: 1.3, loopRate: 96 },
};

export const DEFECT_TYPES = {
  crack: { name: '裂缝', cls: 'crack', unit: 'mm', color: '#2fe3c8' },
  corrosion: { name: '腐蚀', cls: 'corrosion', unit: 'cm²', color: '#ffb347' },
  spall: { name: '剥落', cls: 'spall', unit: 'cm²', color: '#ff8fa0' },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const norm180 = (deg) => ((deg + 180) % 360 + 360) % 360 - 180;

/* ---------------- 世界：闸门面板 + 水下障碍 ---------------- */

const WALL_Y = 12;
const BOTTOM_DEPTH = 21.6;
const ROW_DEPTHS = [12.6, 13.8, 15.0, 16.2, 17.4];
const SWEEP_X = 15;

/* 以固定种子生成面板缺陷，保证每次刷新一致 */
function makeDefects() {
  let s = 20261217;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const types = ['crack', 'crack', 'corrosion', 'spall', 'crack', 'corrosion', 'spall', 'crack'];
  const list = [];
  for (let i = 0; i < 18; i++) {
    const type = types[i % types.length];
    const x = -15.5 + rnd() * 31;
    const z = ROW_DEPTHS[Math.floor(rnd() * ROW_DEPTHS.length)] + (rnd() - 0.5) * 0.9;
    const id = 'D-' + String(i + 1).padStart(3, '0');
    if (type === 'crack') {
      const len = 0.24 + rnd() * 1.15;
      list.push({
        id, type, x, z, len, width: +(0.25 + rnd() * 1.4).toFixed(2),
        area: 0, angle: (rnd() - 0.5) * 2.4, sev: len > 1.0 ? 3 : len > 0.55 ? 2 : 1,
        conf: 0, source: '', found: false, tFound: null,
      });
    } else if (type === 'corrosion') {
      const r = 0.06 + rnd() * 0.13;
      list.push({
        id, type, x, z, r, len: 0, width: 0, area: +(Math.PI * r * r * 1e4).toFixed(0),
        angle: rnd() * 3, sev: r > 0.15 ? 3 : r > 0.1 ? 2 : 1, conf: 0, source: '', found: false, tFound: null,
      });
    } else {
      const r = 0.05 + rnd() * 0.1;
      list.push({
        id, type, x, z, r, len: 0, width: 0, area: +(Math.PI * r * r * 1e4).toFixed(0),
        angle: rnd() * 3, sev: r > 0.12 ? 3 : 2, conf: 0, source: '', found: false, tFound: null,
      });
    }
  }
  return list;
}

/* 声呐可探测的水下障碍（水平二维） */
const OBSTACLES = [
  { kind: 'line', x1: -30, y1: WALL_Y, x2: 30, y2: WALL_Y, refl: 0.62, label: '闸门面板' },
  { kind: 'circle', x: 7.6, y: 8.7, r: 0.55, refl: 0.85, label: '漂浮杂物' },
  { kind: 'circle', x: -4.4, y: 6.1, r: 0.78, refl: 0.8, label: '门槽导轨' },
  { kind: 'circle', x: 0.6, y: 4.2, r: 0.42, refl: 0.76, label: '悬浮木块' },
  { kind: 'circle', x: -11.2, y: 5.2, r: 0.65, refl: 0.8, label: '检修平台支柱' },
];

export class Engine {
  constructor() {
    this.listeners = new Set();
    this.manual = { surge: 0, sway: 0, heave: 0, yawRate: 0 };
    this._sonarClock = 0;
    this._detectClock = 0;
    this._slamClock = 0;
    this._track = new Map();
    this._lastFrame = 0;
    this._fpsSamples = [];
    this._linkLostAt = null;
    this._defectLib = makeDefects();

    this.state = {
      t: 0,
      wallClock: 0,
      mode: 'auto', // auto | semi | manual
      task: '巡检中',
      running: true,
      pose: { x: -SWEEP_X, y: WALL_Y - 1.25, depth: 12.6, yaw: 90, pitch: -0.6, roll: 0.4 },
      vel: { surge: 0, sway: 0, heave: 0, yawRate: 0 },
      cmd: { surge: 0, sway: 0, heave: 0, yawRate: 0 },
      rowIndex: 0,
      rowDir: 1,
      rowProgress: 0,
      joints: Array.from({ length: 6 }, (_, i) => ({ angle: 0, target: 0, temp: 30.5 + i * 0.4, torque: 0.2, enc: 0 })),
      deform: false,
      thrusters: [
        { id: 'T1', pos: '艏左45°', thrust: 0, rpm: 0, amp: 0.4, temp: 29, health: 'ok' },
        { id: 'T2', pos: '艏右45°', thrust: 0, rpm: 0, amp: 0.4, temp: 29, health: 'ok' },
        { id: 'T3', pos: '艉左45°', thrust: 0, rpm: 0, amp: 0.4, temp: 29, health: 'ok' },
        { id: 'T4', pos: '艉右45°', thrust: 0, rpm: 0, amp: 0.4, temp: 29, health: 'ok' },
        { id: 'T5', pos: '垂向-左', thrust: 0, rpm: 0, amp: 0.3, temp: 28, health: 'ok' },
        { id: 'T6', pos: '垂向-右', thrust: 0, rpm: 0, amp: 0.3, temp: 28, health: 'ok' },
      ],
      power: { pct: 87.4, voltage: 48.2, current: 13.4, remaining: 3.6, usedWh: 0, drainScale: 15 },
      water: { temp: 14.2, ntu: 38, vis: 0.62, current: 0.12, currentDir: 214, salinity: 0.32, ph: 7.6 },
      env: { bottom: BOTTOM_DEPTH, altitude: BOTTOM_DEPTH - 12.6, wallDist: 1.25, surface: 0 },
      link: { status: '正常', type: '光纤 / 岸电', latency: 26, quality: 96, lostFor: 0, reconnect: 0 },
      sensors: {
        fog: { status: '正常', bias: 0.032, temp: 42.6 },
        dvl: { status: '底锁', altitude: BOTTOM_DEPTH - 12.6, vel: 0.21, beams: 4, lock: 0.98 },
        depth: { status: '正常', value: 12.6, pres: 12.8 },
        sonar: { status: '正常', gain: 62, enhance: true },
        camera: { status: '正常', enhance: true, lights: 68, zoom: 1 },
        imu: { status: '正常', pitch: -0.6, roll: 0.4 },
      },
      camera: { enhance: true, lights: 68, zoom: 1, locked: 0 },
      sonar: {
        targets: [], beams: new Float32Array(CFG.sonar.beams),
        dist: new Float32Array(CFG.sonar.beams).fill(10),
        refl: new Float32Array(CFG.sonar.beams),
        maxRange: 10, gain: 62, enhance: true, sweep: 0,
      },
      slam: {
        traj: [], ate: 0.0, consistency: 0.0, features: 640, loopClosures: 0,
        confidence: 0.94, coverage: 0, area: 0, drift: 0, frames: 0,
      },
      fusion: { optical: 0.62, acoustic: 0.38 },
      defects: [],
      events: [],
      detections: [],
      history: { depth: [], ate: [], features: [], current: [] },
      stats: { distance: 0, fps: 60, sonarTracks: 0, areaRate: 0 },
      mission: {
        code: 'WX-2026-1217-03',
        name: '泄洪闸门水下检测',
        site: '澜沧江 · 3# 泄洪闸门',
        part: '闸门面板 / 门槽导轨',
        operator: '地面站 · 操作手 01',
        targetArea: 168,
      },
    };

    this._seedHistory();
    this._addEvent('info', '任务已下发', '任务 WX-2026-1217-03 已加载，覆盖式巡检航线共 5 条测线');
    this._addEvent('info', '光声融合就绪', '光学/声呐时空基准已对齐，外参残差 2.1 mm / 0.3°');
  }

  _seedHistory() {
    const h = this.state.history;
    for (let i = 0; i < 70; i++) {
      h.depth.push(12.6 + Math.sin(i / 6) * 0.4);
      h.ate.push(0.06 + Math.sin(i / 4) * 0.008);
      h.features.push(620 + Math.sin(i / 5) * 30);
      h.current.push(0.12 + Math.sin(i / 7) * 0.02);
    }
  }

  /* ---------------- 订阅 ---------------- */

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  start() {
    if (this._raf) return;
    this._lastFrame = performance.now();
    const loop = (now) => {
      const dtReal = Math.min(0.1, (now - this._lastFrame) / 1000);
      this._lastFrame = now;
      this._fps(dtReal);
      if (this.state.running) this.tick(dtReal);
      this.listeners.forEach((fn) => fn(this.state, dtReal));
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  _fps(dt) {
    if (dt <= 0) return;
    this._fpsSamples.push(1 / dt);
    if (this._fpsSamples.length > 30) this._fpsSamples.shift();
    const avg = this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length;
    this.state.stats.fps = Math.min(60, Math.round(avg));
  }

  /* ---------------- 主循环 ---------------- */

  tick(dt) {
    const s = this.state;
    s.t += dt;
    s.wallClock += dt;

    this._pilot(dt);
    this._dynamics(dt);
    this._joints(dt);
    this._thrusters(dt);
    this._power(dt);
    this._environment(dt);
    this._link(dt);

    this._sonarClock += dt;
    if (this._sonarClock >= 0.1) {
      this._sonarClock = 0;
      this._sonar();
    }
    this._detectClock += dt;
    if (this._detectClock >= 0.2) {
      this._detectClock = 0;
      this._opticalDetect();
      this._sonarDetect();
    }
    this._slamClock += dt;
    if (this._slamClock >= 0.25) {
      this._slamClock = 0;
      this._slam();
    }
    this._historyClock = (this._historyClock || 0) + dt;
    if (this._historyClock >= 0.35) {
      this._historyClock = 0;
      this._pushHistory();
    }
    this._coverage(dt);
  }

  /* ---------------- 自动驾驶 ---------------- */

  _pilot(dt) {
    const s = this.state;
    const p = s.pose;

    if (s.mode === 'manual') {
      s.cmd.surge = this.manual.surge;
      s.cmd.sway = this.manual.sway;
      s.cmd.heave = this.manual.heave;
      s.cmd.yawRate = this.manual.yawRate;
      s.rowProgress = clamp(s.rowProgress, 0, 1);
      return;
    }

    // 艏向保持：正对检测面（yaw = 90°）
    const yawErr = norm180(90 - p.yaw);
    s.cmd.yawRate = clamp(yawErr * 0.035, -0.5, 0.5);

    // 沿壁横移跟随测线
    const targetX = s.rowDir * SWEEP_X;
    const xErr = targetX - p.x;
    let sway = clamp(xErr * 0.85, -0.28, 0.28);
    if (s.mode === 'semi') sway *= 0.75;

    // 深度保持
    const targetDepth = ROW_DEPTHS[s.rowIndex];
    const depthErr = targetDepth - p.depth;
    let heave = clamp(depthErr * 0.8 - s.vel.heave * 0.6, -0.22, 0.22);
    if (s.mode === 'semi') heave = clamp(heave + this.manual.heave * 0.5, -0.25, 0.25);

    // 贴壁距离保持（声呐/视觉近距量测）
    const wallErr = 1.25 - (WALL_Y - p.y);
    s.cmd.surge = clamp(wallErr * 0.3, -0.06, 0.06);
    s.cmd.sway = sway;
    s.cmd.heave = heave;

    // 测线切换
    if (Math.abs(xErr) < 0.35) {
      if (s.rowIndex < ROW_DEPTHS.length - 1) {
        s.rowIndex += 1;
        s.rowDir *= -1;
        this._addEvent('info', '测线完成', `第 ${s.rowIndex} / ${ROW_DEPTHS.length} 条测线已达端点，转入 Z 字覆盖`);
      } else if (s.task === '巡检中') {
        s.task = '已完成';
        this._addEvent('info', '覆盖巡检完成', '全部测线覆盖完成，覆盖率 100%，转入缺陷回查');
      }
    }
    s.rowProgress = clamp(1 - Math.abs(xErr) / (SWEEP_X * 2), 0, 1);
  }

  /* ---------------- 六自由度动力学 ---------------- */

  _dynamics(dt) {
    const s = this.state;
    const p = s.pose;
    const k = 1 - Math.exp(-dt / 0.45);

    s.vel.surge += (s.cmd.surge - s.vel.surge) * k;
    s.vel.sway += (s.cmd.sway - s.vel.sway) * k;
    s.vel.heave += (s.cmd.heave - s.vel.heave) * k;
    s.vel.yawRate += (s.cmd.yawRate - s.vel.yawRate) * k;

    const rad = (p.yaw * Math.PI) / 180;
    const fx = Math.cos(rad), fy = Math.sin(rad);
    const rx = Math.sin(rad), ry = -Math.cos(rad);

    const cur = s.water.current;
    const cRad = (s.water.currentDir * Math.PI) / 180;
    const cx = Math.cos(cRad) * cur, cy = Math.sin(cRad) * cur;

    const vx = fx * s.vel.surge + rx * s.vel.sway + cx;
    const vy = fy * s.vel.surge + ry * s.vel.sway + cy;

    p.x += vx * dt;
    p.y += vy * dt;
    p.x = clamp(p.x, -SWEEP_X - 3, SWEEP_X + 3);
    p.y = clamp(p.y, WALL_Y - 3.2, WALL_Y - 0.55);
    p.depth = clamp(p.depth + s.vel.heave * dt, 2, BOTTOM_DEPTH - 1.2);
    p.yaw = norm180(p.yaw + s.vel.yawRate * dt * 57.3);

    s.stats.distance += Math.hypot(vx, vy) * dt;

    // 姿态扰动（水流 + 推进器反扭矩 + 关节变形）
    const deformPitch = s.deform ? 2.6 : 0;
    p.roll = clamp(Math.sin(s.t * 0.9) * 1.1 + s.vel.sway * 6 + rand(-0.2, 0.2), -6, 6);
    p.pitch = clamp(-0.6 + Math.sin(s.t * 0.62 + 1) * 0.9 + s.vel.surge * 4 - deformPitch, -8, 4);

    s.sensors.imu.pitch = p.pitch + rand(-0.05, 0.05);
    s.sensors.imu.roll = p.roll + rand(-0.05, 0.05);
  }

  /* ---------------- 六关节 ---------------- */

  _joints(dt) {
    const s = this.state;
    const amp = s.deform ? 21 : 6.5;
    for (let i = 0; i < 6; i++) {
      const j = s.joints[i];
      const wave = Math.sin(s.t * (s.deform ? 0.9 : 0.55) - i * 0.62);
      j.target = clamp(amp * wave, -CFG.body.jointOper, CFG.body.jointOper);
      j.angle = lerp(j.angle, j.target, 1 - Math.exp(-dt / 0.35));
      j.enc = +(j.angle + rand(-0.03, 0.03)).toFixed(2);
      j.torque = +(0.15 + Math.abs(Math.sin(s.t * 0.8 + i)) * 0.55 + (s.deform ? 0.6 : 0)).toFixed(2);
      j.temp = clamp(j.temp + (28 + Math.abs(j.torque) * 6 - j.temp) * dt * 0.05, 24, 55);
    }
  }

  /* ---------------- 推进器推力分配 ---------------- */

  _thrusters(dt) {
    const s = this.state;
    const cS = s.cmd.surge / CFG.body.speedMax;
    const cW = s.cmd.sway / CFG.body.speedMax;
    const cH = s.cmd.heave / 0.3;
    const cY = s.cmd.yawRate / 0.5;
    const maxT = 5.0;

    // 4 台水平推进器与艏线成 45° 交叉；2 台垂向
    const raw = [
      0.5 * cS + 0.5 * cW + 0.18 * cY,
      0.5 * cS - 0.5 * cW - 0.18 * cY,
      0.5 * cS - 0.5 * cW + 0.18 * cY,
      0.5 * cS + 0.5 * cW - 0.18 * cY,
      -0.62 * cH,
      -0.62 * cH,
    ];

    s.thrusters.forEach((t, i) => {
      if (t.health === 'fail') {
        t.thrust = 0; t.rpm = 0; t.amp = 0;
        return;
      }
      const u = clamp(raw[i], -1, 1);
      const degrade = s.thrusters.some((x) => x.health === 'fail') ? 0.78 : 1;
      t.thrust = +(u * maxT * degrade).toFixed(2);
      t.rpm = Math.round(Math.abs(u) * 640 * degrade);
      t.amp = +(0.35 + Math.abs(u) * 3.1).toFixed(2);
      t.temp = clamp(t.temp + (26 + Math.abs(u) * 16 - t.temp) * dt * 0.12, 22, 62);
    });
  }

  /* ---------------- 能源 ---------------- */

  _power(dt) {
    const s = this.state;
    const load = 0.62 + Math.abs(s.vel.sway) * 0.5 + Math.abs(s.vel.heave) * 0.7 + (s.sensors.camera.status === '正常' ? 0.12 : 0);
    const watt = CFG.power.avgW * load;
    s.power.current = +(watt / 48.2).toFixed(1);
    s.power.voltage = +(48.6 - (1 - s.power.pct / 100) * 3.4 + rand(-0.05, 0.05)).toFixed(2);

    const wh = (watt * dt) / 3600 * s.power.drainScale;
    s.power.usedWh += wh;
    s.power.pct = clamp(s.power.pct - (wh / CFG.power.capacityWh) * 100, 0, 100);
    s.power.remaining = (s.power.pct / 100) * CFG.body.enduranceBattery;

    if (s.power.pct <= CFG.power.returnPct && s.task !== '返航' && s.task !== '上浮') {
      s.task = '返航';
      this._addEvent('warn', '电量低 · 触发返航', `剩余电量 ${s.power.pct.toFixed(1)}%，低于 ${CFG.power.returnPct}% 阈值，按预案返航`);
    }
    if (s.power.pct <= CFG.power.forcePct && s.task !== '上浮') {
      s.task = '上浮';
      s.mode = 'auto';
      this._addEvent('crit', '电量严重不足 · 强制上浮', `剩余电量 ${s.power.pct.toFixed(1)}%，关闭非必要负载并执行上浮程序`);
    }
  }

  /* ---------------- 环境与水质 ---------------- */

  _environment(dt) {
    const s = this.state;
    const w = s.water;
    w.temp = +(14.2 + Math.sin(s.t / 90) * 0.25 + rand(-0.03, 0.03)).toFixed(2);
    w.current = +(0.12 + Math.sin(s.t / 40) * 0.035 + rand(-0.01, 0.01)).toFixed(3);
    w.currentDir = 214 + Math.round(Math.sin(s.t / 70) * 6);
    w.vis = +clamp(1.55 - (w.ntu / 60) * 1.1, 0.18, 1.6).toFixed(2);

    s.env.wallDist = +(WALL_Y - s.pose.y).toFixed(2);
    s.env.altitude = +(BOTTOM_DEPTH - s.pose.depth).toFixed(2);
    s.env.bottom = BOTTOM_DEPTH;

    s.sensors.dvl.altitude = s.env.altitude;
    s.sensors.dvl.vel = +(Math.hypot(s.vel.surge, s.vel.sway) + rand(-0.01, 0.01)).toFixed(2);
    s.sensors.dvl.lock = clamp(0.99 - (s.env.altitude > 40 ? 0.3 : 0), 0, 1);
    s.sensors.depth.value = +(s.pose.depth + rand(-0.008, 0.008)).toFixed(2);
    s.sensors.depth.pres = +(s.pose.depth * 1.005 + 0.1).toFixed(2);

    const optical = clamp(0.97 - (w.ntu / 72), 0.16, 0.95);
    s.fusion.optical = +optical.toFixed(2);
    s.fusion.acoustic = +(1 - optical).toFixed(2);

    // 视觉有效视距不足 0.5 m 时提高声呐权重（文档切换判据）
    s.camera.locked = w.vis > s.env.wallDist * 0.55 ? 1 : 0.35;
  }

  /* ---------------- 链路 ---------------- */

  _link(dt) {
    const s = this.state;
    if (s.link.status === '中断') {
      s.link.lostFor += dt;
      if (s.link.lostFor > CFG.safety.linkTimeout) {
        if (s.task !== '悬停' && s.task !== '上浮') {
          s.task = '悬停';
          this._addEvent('warn', '通信中断 · 原地悬停', `链路超时 ${CFG.safety.linkTimeout} s 判为中断，原地悬停保持并尝试重连`);
        }
      }
      if (s.link.lostFor > CFG.safety.linkAscend && s.task !== '上浮') {
        s.task = '上浮';
        s.mode = 'manual';
        this._addEvent('crit', '失联超时 · 自动上浮', `中断超过 ${CFG.safety.linkAscend} s，按原航线上浮至水面`);
      }
      s.link.quality = 0;
      s.link.latency = 0;
    } else {
      s.link.lostFor = 0;
      s.link.quality = clamp(96 - Math.abs(Math.sin(s.t / 12)) * 4 + rand(-1, 1), 78, 100);
      s.link.latency = Math.round(24 + Math.sin(s.t / 8) * 5 + rand(-1, 1));
    }
  }

  /* ---------------- 声呐 ---------------- */

  _sonar() {
    const s = this.state;
    const N = CFG.sonar.beams;
    const half = (CFG.sonar.fov / 2) * (Math.PI / 180);
    const maxR = s.sonar.maxRange;
    const p = s.pose;
    const beams = s.sonar.beams;
    const dArr = s.sonar.dist;
    const rArr = s.sonar.refl;
    const gain = s.sonar.gain / 60;

    for (let i = 0; i < N; i++) {
      const a = ((i / (N - 1)) * 2 - 1) * half;
      const ang = (p.yaw * Math.PI) / 180 + a;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let dist = maxR, refl = 0;

      for (const o of OBSTACLES) {
        let d = Infinity;
        if (o.kind === 'line') {
          const t = (o.y1 - p.y) / (dy || 1e-6);
          if (t > 0.1) {
            const hx = p.x + dx * t;
            if (hx >= o.x1 && hx <= o.x2) d = t;
          }
        } else {
          const ox = o.x - p.x, oy = o.y - p.y;
          const proj = ox * dx + oy * dy;
          if (proj > 0) {
            const perp2 = ox * ox + oy * oy - proj * proj;
            const r2 = o.r * o.r;
            if (perp2 < r2) d = proj - Math.sqrt(r2 - perp2);
          }
        }
        if (d > 0 && d < dist) { dist = d; refl = o.refl; }
      }

      dArr[i] = dist;
      rArr[i] = refl;
      // 回波幅值（供占据栅格累积与目标强度显示）
      const amp = dist < maxR
        ? clamp(refl * (0.55 + (1 - dist / maxR) * 0.5) * gain, 0, 1) * (0.85 + Math.random() * 0.3)
        : Math.random() * 0.05;
      beams[i] = clamp(amp, 0, 1);
    }
    s.sonar.sweep = (s.sonar.sweep + 0.12) % 1;
  }

  _sonarDetect() {
    const s = this.state;
    const p = s.pose;
    const list = [];

    // 面板缺陷的声呐回波（决策级融合）
    const visible = [];
    for (const o of OBSTACLES) {
      const range = Math.hypot(o.x - p.x, o.y - p.y);
      const bearing = norm180((Math.atan2(o.y - p.y, o.x - p.x) * 180) / Math.PI - p.yaw);
      if (o.kind === 'circle' && range < 20 && Math.abs(bearing) < 62) {
        visible.push({ kind: 'obstacle', id: o.label, label: o.label, bearing: +bearing.toFixed(1), range: +range.toFixed(1), conf: 0.9 });
      }
    }
    const wallRange = WALL_Y - p.y;
    const defective = this._defectLib
      .filter((d) => Math.abs(d.x - p.x) < 7 && Math.abs(d.z - p.depth) < 2.6)
      .slice(0, 3)
      .map((d) => {
        const bearing = norm180((Math.atan2(WALL_Y - p.y, d.x - p.x) * 180) / Math.PI - p.yaw);
        return {
          kind: 'defect',
          id: d.id,
          label: DEFECT_TYPES[d.type].name,
          bearing: +bearing.toFixed(1),
          range: +Math.hypot(d.x - p.x, wallRange).toFixed(1),
          conf: 0.72 + Math.random() * 0.2,
          type: d.type,
        };
      });
    s.sonar.targets = [...defective, ...visible].slice(0, 7);
    s.stats.sonarTracks = s.sonar.targets.length;
  }

  /* ---------------- 光学检测 ---------------- */

  _viewWindow() {
    const s = this.state;
    const dist = Math.max(0.7, s.env.wallDist);
    const fov = ((CFG.camera.fov * Math.PI) / 180) * 0.92;
    const w = 2 * dist * Math.tan(fov / 2) / s.camera.zoom;
    return { w, h: w * 0.6 };
  }

  _opticalDetect() {
    const s = this.state;
    if (s.sensors.camera.status !== '正常') return;
    const win = this._viewWindow();
    const p = s.pose;
    const turbidPenalty = clamp((s.water.ntu - 20) / 120, 0, 0.25);
    const enhancing = s.camera.enhance;

    for (const d of this._defectLib) {
      const inView = Math.abs(d.x - p.x) < win.w / 2 + 0.2 && Math.abs(d.z - p.depth) < win.h / 2 + 0.2;
      const rec = this._track.get(d.id) || { conf: 0, source: '' };
      if (inView) {
        rec.conf = clamp(rec.conf + 0.14 + (enhancing ? 0.06 : -0.05) - turbidPenalty, 0, 0.99);
      } else {
        rec.conf = clamp(rec.conf - 0.09, 0, 0.99);
      }
      this._track.set(d.id, rec);
      if (!d.found) {
        d.conf = +rec.conf.toFixed(3);
        d.source = s.fusion.acoustic > s.fusion.optical ? '光声融合' : '光学';
      }

      if (rec.conf > 0.55 && !d.found) {
        d.found = true;
        d.conf = +(0.78 + rec.conf * 0.2).toFixed(3);
        d.tFound = s.t;
        d.source = s.fusion.acoustic > s.fusion.optical ? '光声融合' : '光学';
        s.defects.push({ ...d, source: d.source, wallSide: '闸门面板' });
        this._addEvent('info', `检出${DEFECT_TYPES[d.type].name} ${d.id}`,
          `${DEFECT_TYPES[d.type].name} · ${d.type === 'crack' ? `长度 ${(d.len * 1000).toFixed(0)} mm / 最大宽度 ${d.width} mm` : `面积 ${d.area} cm²`} · 置信度 ${(d.conf * 100).toFixed(1)}%`);
      }
    }

    // 声呐单独确认的目标（"仅声呐"标记）
    if (s.fusion.acoustic > 0.55) {
      for (const t of s.sonar.targets) {
        if (t.kind !== 'defect') continue;
        const d = this._defectLib.find((x) => x.id === t.id);
        if (d && !d.found && t.conf > 0.7) {
          d.found = true;
          d.conf = +t.conf.toFixed(3);
          d.tFound = s.t;
          d.source = '仅声呐';
          s.defects.push({ ...d, source: '仅声呐', wallSide: '闸门面板' });
          this._addEvent('warn', `仅声呐检出 ${d.id}`, `浑浊工况光学置信不足，由声呐支路确认 ${DEFECT_TYPES[d.type].name}，已标注“仅声呐”`);
        }
      }
    }

    s.detections = this._defectLib.filter((d) => this._track.get(d.id)?.conf > 0.3);
  }

  /* ---------------- SLAM ---------------- */

  _slam() {
    const s = this.state;
    const p = s.pose;
    const traj = s.slam.traj;
    traj.push({ x: +p.x.toFixed(2), y: +p.y.toFixed(2), d: +p.depth.toFixed(2), t: +s.t.toFixed(1) });
    if (traj.length > 2400) traj.shift();
    s.slam.frames += 1;
    s.slam.ate = +clamp(CFG.metrics.ateOpen * 100 - 2 + Math.sin(s.t / 9) * 0.8 + rand(-0.2, 0.2), 1, 14).toFixed(1);
    s.slam.consistency = +clamp(CFG.metrics.consistency + rand(-0.004, 0.004), 0.02, 0.06).toFixed(3);
    s.slam.features = Math.round(
      (s.water.ntu < 20 ? 640 : 300) * (s.sensors.camera.status === '正常' ? 1 : 0.45) + rand(-20, 20) + (s.camera.enhance ? 110 : 0)
    );
    s.slam.confidence = +clamp(0.9 + Math.sin(s.t / 20) * 0.04, 0.8, 0.99).toFixed(2);
    if (s.rowProgress > 0.98) s.slam.loopClosures = Math.max(s.slam.loopClosures, s.rowIndex);
  }

  _coverage(dt) {
    const s = this.state;
    const speed = Math.hypot(s.vel.surge, s.vel.sway);
    const swath = 1.15;
    s.slam.area = +(s.slam.area + speed * dt * swath * 0.86).toFixed(1);
    s.stats.areaRate = +(speed * swath * 0.86 * 3600).toFixed(0);
    const rowsDone = s.rowIndex + s.rowProgress;
    s.slam.coverage = +clamp((rowsDone / ROW_DEPTHS.length) * 100, 0, 100).toFixed(1);
    s.slam.area = Math.min(s.slam.area, 240);
  }

  _pushHistory() {
    const h = this.state.history;
    h.depth.push(this.state.pose.depth);
    h.ate.push(this.state.slam.ate / 100);
    h.features.push(this.state.slam.features);
    h.current.push(this.state.water.current);
    ['depth', 'ate', 'features', 'current'].forEach((k) => {
      if (h[k].length > 80) h[k].shift();
    });
  }

  /* ---------------- 操作接口 ---------------- */

  setMode(mode) {
    this.state.mode = mode;
    const label = { auto: '自动巡检', semi: '半自动辅助', manual: '人工接管' }[mode];
    this._addEvent('info', `切换工作模式：${label}`, mode === 'manual' ? '由操作手直接操纵，自主避障仍在线' : '按航线自主执行，避障在线');
  }

  setManual(patch) {
    Object.assign(this.manual, patch);
  }

  setParam(path, value) {
    const parts = path.split('.');
    let o = this.state;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = value;
  }

  toggleDeform() {
    this.state.deform = !this.state.deform;
    this._addEvent('info', this.state.deform ? '进入变形通过模式' : '退出变形通过模式',
      this.state.deform ? '六关节按 S 形变形，最小通过直径 0.30 m' : '恢复串列巡航构型');
  }

  hover() {
    this.state.task = '悬停';
    this.state.rowDir = this.state.rowDir;
    this._addEvent('info', '定点悬停已激活', '姿态—位置双闭环投入，抑制水流扰动');
  }

  resume() {
    this.state.task = '巡检中';
    if (this.state.sensors.camera.status !== '正常') this.state.sensors.camera.status = '正常';
    if (this.state.link.status === '中断') this.state.link.status = '正常';
    this._addEvent('info', '任务恢复', '恢复覆盖式巡检航线');
  }

  ascend() {
    this.state.task = '上浮';
    this.state.mode = 'auto';
    this._addEvent('warn', '执行上浮程序', '关闭非必要负载，按应急程序上浮至水面');
  }

  simulate(kind) {
    const s = this.state;
    if (kind === 'link') {
      if (s.link.status === '中断') {
        s.link.status = '正常';
        this._addEvent('info', '通信链路恢复', `链路质量 ${s.link.quality.toFixed(0)}%，时延 ${s.link.latency} ms`);
      } else {
        s.link.status = '中断';
        s.link.lostFor = 0;
        this._addEvent('crit', '通信链路中断', '链路超时 5 s 判为中断；原地悬停保持，30 s 无链路按原航线上浮');
      }
      return;
    }
    if (kind === 'battery') {
      s.power.pct = 19.3;
      this._addEvent('warn', '模拟电量下降', '剩余电量 19.3%，低于返航阈值 20%');
      return;
    }
    if (kind === 'thruster') {
      const t = s.thrusters.find((x) => x.health === 'ok');
      if (t) {
        t.health = 'fail';
        this._addEvent('crit', `推进器 ${t.id} 失效`, '由转速/电流反馈与速度残差联合判定，切换带约束推力分配，降速至 0.2 m/s');
      }
      return;
    }
    if (kind === 'sensor') {
      if (s.sensors.camera.status === '正常') {
        s.sensors.camera.status = '失效';
        this._addEvent('crit', '视觉载荷失效', '切换至声呐与 DVL 主导，仅保留“仅声呐”标记目标');
      } else {
        s.sensors.camera.status = '正常';
        this._addEvent('info', '视觉载荷恢复', '双目相机恢复，光声融合权重按能见度自适应');
      }
      return;
    }
    if (kind === 'turbidity') {
      s.water.ntu = s.water.ntu > 30 ? 6 : 52;
      this._addEvent('warn', '水质工况切换', `浊度调整为 NTU≈${s.water.ntu}，光声融合权重自适应重分配`);
      return;
    }
    if (kind === 'reset') {
      location.reload();
    }
  }

  _addEvent(level, title, detail) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    this.state.events.unshift({ id: Math.random().toString(36).slice(2, 8), level, title, detail, time: `${hh}:${mm}:${ss}`, t: this.state.t });
    if (this.state.events.length > 60) this.state.events.pop();
  }
}

export const engine = new Engine();
export const WORLD = { WALL_Y, BOTTOM_DEPTH, ROW_DEPTHS, SWEEP_X, OBSTACLES };

/* 工具 */
export const helpers = {
  clamp, lerp, rand, norm180,
  fmtTime(sec) {
    const s = Math.floor(sec % 60);
    const m = Math.floor(sec / 60) % 60;
    const h = Math.floor(sec / 3600);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  },
  getDefectLib() { return engine._defectLib; },
};
