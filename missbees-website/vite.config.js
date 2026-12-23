import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { createDeliveryHandler } from './server/delivery.js'
import { createCateringHandler, createStaffHandler } from './server/catering.js'
import { createContactHandler } from './server/contact.js'
import { createMonnifyCheckout, createMonnifyWebhook } from './server/monnify.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const handlers = new Map([
    ['/api/delivery', createDeliveryHandler(env)],
    ['/api/catering', createCateringHandler(env)],
    ['/api/staff', createStaffHandler(env)],
    ['/api/contact', createContactHandler(env)],
    ['/api/monnify-webhook', createMonnifyWebhook(env)],
    ['/api/monnify-checkout', createMonnifyCheckout(env)],
  ])
  const mountOrders = (server) => {
    server.middlewares.use((req, res, next) => {
      const handler = handlers.get(req.url?.split('?')[0])
      return handler ? handler(req, res) : next()
    })
  }

  return {
    plugins: [
      react(),
      { name: 'orders-api', configureServer: mountOrders, configurePreviewServer: mountOrders },
    ],
  }
})
