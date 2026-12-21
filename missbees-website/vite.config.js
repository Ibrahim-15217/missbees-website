import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { createDeliveryHandler } from './server/delivery.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const delivery = createDeliveryHandler(loadEnv(mode, process.cwd(), ''))
  const mountDelivery = (server) => {
    server.middlewares.use((req, res, next) => {
      if (req.url?.split('?')[0] !== '/api/delivery') return next()
      return delivery(req, res)
    })
  }

  return {
    plugins: [
      react(),
      { name: 'delivery-api', configureServer: mountDelivery, configurePreviewServer: mountDelivery },
    ],
  }
})
