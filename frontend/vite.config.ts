import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  // 只读取服务地址配置；没有 VITE_ 密钥，也不把根 .env 注入客户端。
  const env = loadEnv(mode, '..', ['APP_', 'FRONTEND_'])
  const origin = new URL(env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173')
  const backendHost = env.APP_HOST || '127.0.0.1'
  const backendPort = Number(env.APP_PORT || 8000)
  if (!['127.0.0.1', 'localhost'].includes(origin.hostname) || origin.protocol !== 'http:'
      || !['127.0.0.1', 'localhost'].includes(backendHost)
      || !Number.isInteger(backendPort) || backendPort < 1024 || backendPort > 65535) {
    throw new Error('请检查项目根 .env：仅允许本机地址和有效端口。')
  }
  const proxy = { '/api': { target: `http://${backendHost}:${backendPort}`, changeOrigin: false } }
  return {
    plugins: [vue()],
    server: { host: origin.hostname, port: Number(origin.port || 80), strictPort: true, proxy },
    preview: { host: origin.hostname, port: Number(origin.port || 80), strictPort: true, proxy },
  }
})
