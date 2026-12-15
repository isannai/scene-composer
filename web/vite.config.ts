import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 화면만 담당 (정적 파일로 빌드). 개발 중에는 /api · /art 를 server(5181)로 넘김
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5180,
    proxy: { '/api': 'http://localhost:5181', '/art': 'http://localhost:5181' },
  },
});
