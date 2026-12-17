/* ============================================================
   三维机器人与水下场景
   七节六关节串列构型 · 4 水平 45° 矢量推进器 + 2 垂向推进器
   ============================================================ */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const DEPTH_REF = 12.6;
const SECTION_LEN = [0.22, 0.24, 0.24, 0.24, 0.2, 0.2, 0.28];
const GAP = 0.013;
const RADIUS = 0.045;

function concreteTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#8b8f86';
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 110 + Math.random() * 70;
    g.fillStyle = `rgba(${v},${v},${v * 0.96},${0.05 + Math.random() * 0.2})`;
    g.fillRect(Math.random() * 1024, Math.random() * 512, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(40,44,40,0.35)';
  g.lineWidth = 3;
  for (let y = 60; y < 512; y += 120) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(1024, y);
    g.stroke();
  }
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(${20 + Math.random() * 20},${22 + Math.random() * 16},${20 + Math.random() * 12},${0.25 + Math.random() * 0.4})`;
    g.lineWidth = 1 + Math.random() * 2;
    let x = Math.random() * 1024;
    let y = Math.random() * 512;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (Math.random() - 0.5) * 60;
      y += Math.random() * 30;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 1024, y = Math.random() * 512;
    const r = 10 + Math.random() * 38;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(96,62,34,0.5)');
    grd.addColorStop(1, 'rgba(96,62,34,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RobotScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03141c);
    this.scene.fog = new THREE.FogExp2(0x05222c, 0.05);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 120);
    this.camera.position.set(2.6, 1.35, -2.6);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 12;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.target.set(0, -0.05, -0.8);

    this._buildLights();
    this._buildEnvironment();
    this._buildRobot();
    this._time = 0;
    this._viewMode = 'free';
    this.resize();
  }

  _buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xa8ecff, 0x06262e, 2.1));
    const dir = new THREE.DirectionalLight(0xd2f2ff, 1.9);
    dir.position.set(6, 14, -4);
    this.scene.add(dir);
    const rim = new THREE.DirectionalLight(0x2fe3c8, 1.1);
    rim.position.set(-6, 1, 9);
    this.scene.add(rim);
    const fill = new THREE.DirectionalLight(0x6fc8ff, 0.55);
    fill.position.set(-7, -3, -6);
    this.scene.add(fill);
    const head = new THREE.PointLight(0xeaffff, 2.2, 5.5, 2);
    head.position.set(0.1, 0.05, 0.35);
    this.robotLight = head;
  }

  _buildEnvironment() {
    const env = new THREE.Group();
    this.env = env;
    this.scene.add(env);

    // 闸门面板
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 16, 1, 1),
      new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.92, metalness: 0.02, color: 0x9fb2ab })
    );
    wall.position.set(0, -2.4, 12);
    wall.rotation.y = Math.PI;
    env.add(wall);

    const ribMat = new THREE.MeshStandardMaterial({ color: 0x8e9a92, roughness: 0.75, metalness: 0.25 });
    for (let x = -20; x <= 20; x += 4) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 16, 0.32), ribMat);
      rib.position.set(x, -2.4, 11.85);
      env.add(rib);
    }

    // 水底
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x0a2b30, roughness: 1, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -(21.6 - DEPTH_REF), 4);
    env.add(floor);

    const grid = new THREE.GridHelper(60, 30, 0x1c6a70, 0x0e3a42);
    grid.position.set(0, -(21.6 - DEPTH_REF) + 0.02, 4);
    grid.material.opacity = 0.35;
    grid.material.transparent = true;
    env.add(grid);

    // 水面
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.045, side: THREE.DoubleSide })
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = DEPTH_REF + 0.5;
    env.add(surface);

    // 悬浮颗粒
    const count = 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 2] = -6 + Math.random() * 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xbfeeea, size: 0.035, transparent: true, opacity: 0.5, depthWrite: false });
    this.particles = new THREE.Points(geo, mat);
    env.add(this.particles);

    // 光柱
    for (let i = 0; i < 3; i++) {
      const geo2 = new THREE.ConeGeometry(2.2, 16, 16, 1, true);
      const m = new THREE.MeshBasicMaterial({
        color: 0x8fe6ff, transparent: true, opacity: 0.035,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(geo2, m);
      cone.position.set(-5 + i * 5, 4, 3 + i * 2);
      cone.rotation.z = 0.12;
      env.add(cone);
    }
  }

  _buildRobot() {
    const root = new THREE.Group();
    const attitude = new THREE.Group();
    root.add(attitude);
    this.scene.add(root);
    this.root = root;
    this.attitude = attitude;

    const hull = new THREE.MeshStandardMaterial({ color: 0xdae4e2, roughness: 0.38, metalness: 0.5 });
    const hullDark = new THREE.MeshStandardMaterial({ color: 0x2a4b52, roughness: 0.5, metalness: 0.6 });
    const accent = new THREE.MeshStandardMaterial({ color: 0x1f9e93, roughness: 0.35, metalness: 0.5, emissive: 0x0a4a46, emissiveIntensity: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b2830, roughness: 0.08, metalness: 0.2, transmission: 0.5, thickness: 0.2 });
    this.materials = { hull, hullDark, accent, glass };

    this.jointGroups = [];
    this.propellers = [];

    const body = new THREE.Group();
    attitude.add(body);
    this.segments = [];

    // 串列构型：pivot 依次沿 -Z 串联，节间为单轴俯仰关节
    const floatMat = new THREE.MeshStandardMaterial({ color: 0xf2f5ef, roughness: 0.8, metalness: 0.05 });
    const finMat = new THREE.MeshStandardMaterial({ color: 0x2a4b52, roughness: 0.6, metalness: 0.3 });
    let parent = body;

    SECTION_LEN.forEach((len, i) => {
      const pivot = new THREE.Group();
      if (i > 0) {
        pivot.position.z = -(SECTION_LEN[i - 1] + GAP);
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS * 0.95, RADIUS * 0.95, GAP * 1.8, 24), hullDark);
        ring.rotation.x = Math.PI / 2;
        ring.position.z = -(SECTION_LEN[i - 1] + GAP / 2);
        parent.add(ring);
        const collar = new THREE.Mesh(new THREE.TorusGeometry(RADIUS * 0.88, 0.005, 8, 24), accent);
        collar.position.z = -(SECTION_LEN[i - 1] + GAP / 2);
        parent.add(collar);
        this.jointGroups.push(pivot);
      }
      parent.add(pivot);
      this.segments.push(pivot);

      const sec = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, len, 28), i === 3 ? hullDark : hull);
      sec.rotation.x = Math.PI / 2;
      sec.position.z = -len / 2;
      pivot.add(sec);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS * 1.03, RADIUS * 1.03, 0.012, 24), accent);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = -0.004;
      pivot.add(cap);

      if (i >= 4) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.045, len * 0.7), floatMat);
        blk.position.set(0, RADIUS + 0.026, -len / 2);
        pivot.add(blk);
      }
      parent = pivot;
    });

    // 头部：双目相机 + 补光灯 + 声呐
    const headPivot = this.segments[0];
    const nose = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), hull);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = 0.004;
    headPivot.add(nose);

    const lensGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.02, 20);
    for (const dx of [-0.02, 0.02]) {
      const lens = new THREE.Mesh(lensGeo, glass);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(dx, 0.012, 0.035);
      headPivot.add(lens);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 8, 20), accent);
      halo.position.set(dx, 0.012, 0.045);
      headPivot.add(halo);
    }

    for (const dx of [-0.033, 0.033]) {
      const lamp = new THREE.Mesh(
        new THREE.CircleGeometry(0.012, 18),
        new THREE.MeshBasicMaterial({ color: 0xd8fbff })
      );
      lamp.position.set(dx, -0.015, 0.042);
      headPivot.add(lamp);
    }

    // 前视声呐吊装（头节下方）
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.11), hullDark);
    pod.position.set(0, -RADIUS - 0.022, 0.02);
    headPivot.add(pod);
    const podFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.02, 0.008),
      new THREE.MeshStandardMaterial({ color: 0xf6c65a, emissive: 0x6b4a00, emissiveIntensity: 0.6, roughness: 0.4 })
    );
    podFace.position.set(0, -RADIUS - 0.022, 0.078);
    headPivot.add(podFace);

    // DVL（第 3 节腹部）
    const dvl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 20), accent);
    dvl.position.set(0, -RADIUS - 0.008, -SECTION_LEN[2] / 2);
    this.segments[2].add(dvl);

    // 推进器：4 水平（前后各二，与艏线 45°）+ 2 垂向
    const thrDefs = [
      { x: 0.078, y: 0.012, z: -0.075, seg: 0, axis: 'z', angle: Math.PI / 4, id: 0 },
      { x: -0.078, y: 0.012, z: -0.075, seg: 0, axis: 'z', angle: -Math.PI / 4, id: 1 },
      { x: 0.078, y: 0.012, z: -0.2, seg: 6, axis: 'z', angle: -Math.PI / 4, id: 2 },
      { x: -0.078, y: 0.012, z: -0.2, seg: 6, axis: 'z', angle: Math.PI / 4, id: 3 },
      { x: 0.062, y: 0.012, z: -SECTION_LEN[3] / 2, seg: 3, axis: 'y', angle: 0, id: 4 },
      { x: -0.062, y: 0.012, z: -SECTION_LEN[3] / 2, seg: 3, axis: 'y', angle: 0, id: 5 },
    ];
    thrDefs.forEach((d) => {
      const g = new THREE.Group();
      g.position.set(d.x, d.y, d.z);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.016, 0.02), hullDark);
      bracket.position.set(-Math.sign(d.x) * 0.026, 0, 0);
      g.add(bracket);

      const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.055, 20, 1, true), hullDark);
      const inner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.033, 0.033, 0.05, 20, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x14343a, side: THREE.DoubleSide, roughness: 0.7 })
      );
      const prop = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.005, 0.008), hull);
        blade.position.x = 0.014;
        const holder = new THREE.Group();
        holder.add(blade);
        holder.rotation.z = (b * Math.PI * 2) / 3;
        prop.add(holder);
      }
      if (d.axis === 'z') {
        duct.rotation.x = Math.PI / 2;
        inner.rotation.x = Math.PI / 2;
        prop.rotation.x = Math.PI / 2;
        g.rotation.y = d.angle;
      }
      g.add(duct, inner, prop);
      this.propellers.push({ prop, thruster: d.id });
      this.segments[d.seg].add(g);
    });

    // 尾部稳定鳍
    for (const rot of [0, Math.PI / 2]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.09, 0.14), finMat);
      fin.position.set(0, 0, -SECTION_LEN[6] + 0.03);
      fin.rotation.z = rot;
      this.segments[6].add(fin);
    }

    attitude.add(this.robotLight);
    this.robotLight.position.set(0, 0.06, 0.3);
  }

  setView(mode) {
    this._viewMode = mode;
    if (mode === 'top') this.camera.position.set(0.3, 4.0, -0.9);
    if (mode === 'side') this.camera.position.set(4.0, 0.5, -0.85);
    if (mode === 'close') this.camera.position.set(1.3, 0.55, -1.9);
    if (mode === 'free') this.camera.position.set(2.6, 1.35, -2.6);
    this.controls.target.set(0, -0.05, -0.8);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height || r.width > 6000 || r.height > 6000) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
  }

  render(state, dt) {
    this._time += dt;
    const root = this.root;
    // 机器人固定于场景原点，环境按机体位姿反向平移，保证三维视图始终跟随
    root.position.set(0, 0, 0);
    root.rotation.y = THREE.MathUtils.degToRad(90 - state.pose.yaw);
    this.env.position.set(-state.pose.x, state.pose.depth - DEPTH_REF, -state.pose.y);
    this.attitude.rotation.x = THREE.MathUtils.degToRad(-state.pose.pitch * 2.2);
    this.attitude.rotation.z = THREE.MathUtils.degToRad(state.pose.roll * 1.4);

    state.joints.forEach((j, i) => {
      const g = this.jointGroups[i];
      if (g) g.rotation.x = THREE.MathUtils.degToRad(j.angle * 0.95);
    });

    this.propellers.forEach(({ prop, thruster }) => {
      const t = state.thrusters[thruster];
      const spin = (t.rpm / 60) * dt * Math.PI * 2;
      prop.rotation.y += spin * 6;
    });

    this.robotLight.intensity = 0.6 + state.camera.lights / 100 * 2.4;

    // 颗粒缓慢漂浮
    if (this.particles) {
      this.particles.rotation.y = this._time * 0.015;
      this.particles.position.y = Math.sin(this._time * 0.2) * 0.12;
    }

    if (this._viewMode === 'free') {
      // 轻微跟随
      const target = new THREE.Vector3(0.0, 0, -0.7);
      this.controls.target.lerp(target, 0.02);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
