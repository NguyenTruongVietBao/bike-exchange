import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

/**
 * VNPay return interceptor:
 * BE hardcodes vnp_ReturnUrl = http://localhost:8080/api/vnpay/vnpay-payment-return
 * → Vite runs on 8080 and redirects that path to /payment-success (keeping all query params)
 */
const vnpayReturnPlugin: Plugin = {
  name: 'vnpay-return-intercept',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url?.startsWith('/api/vnpay/vnpay-payment-return')) {
        const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        res.writeHead(302, { Location: `/payment-success${qs}` });
        res.end();
        return;
      }
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), vnpayReturnPlugin],
  define: {
    global: 'window',
  },
  server: {
    port: 5173,
    strictPort: false, // fallback to next available port if 5173 is taken
  },
});
