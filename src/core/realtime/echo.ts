import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import api from '@/core/api/axios'

declare global {
  interface Window {
    Pusher?: typeof Pusher
  }
}

export function isReverbConfigured(): boolean {
  return Boolean(import.meta.env.VITE_REVERB_APP_KEY)
}

/**
 * Buat instance Laravel Echo (Reverb) khusus untuk tablet Customer Facing Display.
 * Menggunakan endpoint otorisasi publik berbasis cookie HttpOnly (`jeevan_cfd_device`),
 * sehingga tidak membutuhkan login akun kasir (`auth:merchant`) dan bebas konflik Single Active Session (DEC-14).
 */
export function createCustomerDisplayEcho(): Echo<'reverb'> | null {
  const key = import.meta.env.VITE_REVERB_APP_KEY
  if (!key) return null

  if (typeof window !== 'undefined') {
    window.Pusher = Pusher
  }

  const scheme = import.meta.env.VITE_REVERB_SCHEME || (window.location.protocol === 'https:' ? 'https' : 'http')
  const host = import.meta.env.VITE_REVERB_HOST || window.location.hostname
  const port = Number(import.meta.env.VITE_REVERB_PORT || (scheme === 'https' ? 443 : 8080))
  const forceTLS = scheme === 'https'

  return new Echo({
    broadcaster: 'reverb',
    key,
    wsHost: host,
    wsPort: port,
    wssPort: port,
    forceTLS,
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel: { name: string }) => ({
      authorize: (socketId: string, callback: (error: Error | null, data: { auth: string } | null) => void) => {
        api
          .post<{ auth: string }>('/public/customer-display/broadcasting/auth', {
            socket_id: socketId,
            channel_name: channel.name,
          })
          .then((response) => {
            callback(null, response.data)
          })
          .catch((error: unknown) => {
            callback(error instanceof Error ? error : new Error('CFD broadcast auth failed'), null)
          })
      },
    }),
  })
}
