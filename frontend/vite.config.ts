import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/**
 * Dev server for laptop + phone demos on the same Wi-Fi:
 *  - binds to 0.0.0.0 so other devices can open http(s)://<laptop-LAN-IP>:5173
 *  - proxies /api and the Socket.IO websocket to the backend, so the phone only needs the Vite URL
 *  - `npm run dev:https` serves over HTTPS with a self-signed certificate, because mobile browsers
 *    only allow GPS (navigator.geolocation) in a secure context.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const apiTarget = env.API_PROXY_TARGET || 'http://localhost:4000'
  const https = mode === 'https'
  const proxy = {
    // xfwd adds X-Forwarded-For so the API rate-limits each device separately (it trusts the loopback proxy).
    '/api': { target: apiTarget, changeOrigin: false, xfwd: true },
    '/socket.io': { target: apiTarget, ws: true, changeOrigin: false, xfwd: true },
  }
  return {
    plugins: [react(), tailwindcss(), ...(https ? [basicSsl({ name: 'responlink-dev' })] : [])],
    server: { host: '0.0.0.0', port: Number(env.FRONTEND_PORT || 5173), strictPort: true, proxy },
    preview: { host: '0.0.0.0', port: 4173, proxy },
  }
})
