import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const sharedAllowedHosts = [
  'rikkei-avatar.online',
  '.rikkei-avatar.online',
  'huongcaoha.site',
  '.huongcaoha.site',
  'localhost',
  '127.0.0.1',
]

const sharedProxy = {
  '/api/v1/dispatch': {
    target: 'http://localhost:8085',
    changeOrigin: true,
  },
  '/api': {
    target: 'http://localhost:8080',
    changeOrigin: true,
  },
  '/ws-logistics': {
    target: 'http://localhost:8080',
    ws: true,
    changeOrigin: true,
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    global: 'window',
  },
  server: {
    host: '0.0.0.0', // Lắng nghe trên mọi interface mạng
    port: 3000,
    hmr: false, // Tránh Vite HMR WebSocket tự động reload trang khi chạy qua Cloudflare Tunnel (huongcaoha.site)
    // Cho phép truy cập từ domain huongcaoha.site và localhost mà không bị Vite chặn Host header
    allowedHosts: sharedAllowedHosts,
    proxy: sharedProxy,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: sharedAllowedHosts,
    proxy: sharedProxy,
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-antd': ['antd', '@ant-design/icons'],
          'vendor-leaflet': ['leaflet'],
          'vendor-icons': ['lucide-react'],
        }
      }
    }
  }
})
