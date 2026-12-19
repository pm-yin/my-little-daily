import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// `npm run dev:phone` serves HTTPS on the local network so a phone can open it
// (phone browsers only allow the camera on HTTPS; the certificate is self-signed).
export default defineConfig(({ mode }) => {
  const phone = mode === 'phone'
  return {
    plugins: [react(), tailwindcss(), ...(phone ? [basicSsl()] : [])],
    server: phone ? { host: true } : undefined,
  }
})
