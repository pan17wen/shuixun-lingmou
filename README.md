# 水巡灵眸 · 水下智能检测地面站

AQUA-SCAN · UNDERWATER INSPECTION CONSOLE —— 一个基于 Vite 的水下机器人地面站前端演示控制台。

**在线预览：<https://pan17wen.github.io/shuixun-lingmou/>**

![地面站总览](docs/screenshots/overview.png)

> **数据说明**：页面中的镜头画面、声呐图像、遥测数据与告警事件均由前端仿真引擎 `src/sim/engine.js` 在浏览器内实时生成，用于演示地面站交互与检测流程，**不是真实拍摄画面或真实设备数据**。

## 功能模块

| 模块 | 说明 |
| --- | --- |
| 总览 | 机器人实时状态、水下实景、声呐、现场操控与任务环境一屏总览 |
| 实景 | 水下镜头画面、DIVE 图像增强、数字变焦、抓拍/录制、浊度工况联动 |
| 声呐 | 前视成像声呐极坐标视图、目标回波与距离标注 |
| 机体 | 七节六关节机器人三维模型（Three.js）、六自由度位姿与推进器状态 |
| 建图 | SLAM 定位、轨迹与占据栅格地图、关键帧 |
| 操控 | 自动 / 半自动 / 人工三种模式、虚拟摇杆、推力分配、应急上浮与急停 |
| 缺陷 | 缺陷列表、构件展开图、缺陷三维重建与量化信息 |
| 告警 | 事件流、分级告警与工况触发演示 |

## 技术栈

- 原生 JavaScript（ES Modules） + HTML + CSS，无前端框架
- [Vite 8](https://vite.dev/) 开发与构建
- [Three.js 0.187](https://threejs.org/) 计算机体三维场景
- Canvas 2D 绘制实景、声呐与地图

## 本地运行

环境要求：Node.js `^20.19.0` 或 `>=22.12.0`（Vite 8 的要求）。

```bash
npm install
npm run dev        # 开发预览 http://127.0.0.1:5173
npm run build      # 生产构建，输出到 dist/
npm run preview    # 预览构建产物 http://127.0.0.1:4173
```

## 目录结构

```text
├─ index.html
├─ src
│  ├─ main.js              # 应用入口、顶部指标与路由
│  ├─ styles.css
│  ├─ render/              # cameraFeed / sonarView / mapView / robotScene 渲染器
│  ├─ sim/engine.js        # 前端仿真引擎（状态、事件、订阅）
│  ├─ ui/helpers.js        # DOM 绑定与绘图小工具
│  └─ views/               # 总览、实景、声呐、机体、建图、操控、缺陷、告警
├─ vite.config.js
└─ package.json
```

## 部署

推送到 `main` 分支后，GitHub Actions 工作流（`.github/workflows/deploy.yml`）会自动执行 `npm ci` 与 `npm run build`，并将 `dist/` 发布到 GitHub Pages。

`vite.config.js` 中设置 `base: './'`，因此构建产物使用相对路径，可直接部署在 `/<仓库名>/` 子路径下。

## 许可证

ISC
