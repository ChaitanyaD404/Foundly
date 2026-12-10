import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { createFoundlyHandler } from '../backend/server.mjs'

function foundlyApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'foundly-api',
    configureServer(server) {
      const { handler, close } = createFoundlyHandler({
        googleOidc: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          redirectUri: env.GOOGLE_REDIRECT_URI,
        },
      })
      server.httpServer?.once('close', () => {
        close()
      })
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith('/api/')) {
          Promise.resolve(handler(req, res)).catch(next)
          return
        }
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), foundlyApiPlugin(loadEnv(mode, process.cwd(), 'GOOGLE_'))],
}))
