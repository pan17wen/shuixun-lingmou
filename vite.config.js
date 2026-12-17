import { defineConfig } from 'vite';

// 使用相对资源路径：本地开发仍在根路径访问，
// 构建产物可直接部署到 GitHub Pages 的项目子路径（/shuixun-lingmou/）。
export default defineConfig({
  base: './',
});
