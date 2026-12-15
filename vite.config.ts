import { defineConfig } from 'vite'
export default defineConfig({
  server: {
    fs: { deny: ['.env*', '**/.pg/**', '**/.git/**', '*.pem', '*.crt'] },
  },
  plugins: [
    {
      name: 'api',
      configureServer(s) {
        s.middlewares.use('/api/hub', async (req, res, next) => {
          try {
            await (await s.ssrLoadModule('/api/hub.ts')).default(req, res)
          } catch (e) {
            next(e)
          }
        })
      },
    },
  ],
})
