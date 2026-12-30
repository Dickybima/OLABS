import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { GET } from './api/prices.js'

// Vercel runs api/ itself; this does the same for `vite dev` and `vite preview`.
const prices = async (_req, res) => {
  res.setHeader('content-type', 'application/json')
  res.end(await (await GET()).text())
}
const serve = (server) => { server.middlewares.use('/api/prices', prices) }

export default defineConfig({ plugins: [react(), { name: 'api', configureServer: serve, configurePreviewServer: serve }] })
