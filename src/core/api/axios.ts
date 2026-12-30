import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api/v1',
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
  },
})

// Sanctum SPA: ambil CSRF cookie sebelum request yang mengubah state
export async function ensureCsrfCookie() {
  await axios.get(
    `${(import.meta.env.VITE_API_URL ?? '').replace(/\/api(\/v1)?\/?$/, '')}/sanctum/csrf-cookie`,
    { withCredentials: true }
  )
}

const POS_DEVICE_BLOCK_CODES = new Set([
  'POS_DEVICE_NOT_REGISTERED',
  'POS_DEVICE_SUSPENDED',
  'POS_DEVICE_REVOKED',
  'POS_DEVICE_BRANCH_MISMATCH',
  'POS_DEVICE_BRANCH_UNAUTHORIZED',
  'POS_DEVICE_SESSION_CONFLICT',
  'POS_DEVICE_FINGERPRINT_MISMATCH',
])

const SESSION_TERMINATION_CODES = new Set([
  'SESSION_REPLACED',
  'SESSION_FORCE_LOGGED_OUT',
  'ACCOUNT_DISABLED',
])

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status as number | undefined
    const errorCode = error.response?.data?.error?.code as string | undefined
    const errorMessage = (error.response?.data?.error?.message ?? error.response?.data?.message) as string | undefined
    const reqUrl = String(error.config?.url ?? '')

    if (status === 401 && typeof window !== 'undefined') {
      const isPublicAuthCall =
        reqUrl.includes('/auth/login') ||
        reqUrl.includes('/auth/register') ||
        reqUrl.includes('/auth/logout')

      if (!isPublicAuthCall) {
        const isExplicitTermination = Boolean(errorCode && SESSION_TERMINATION_CODES.has(errorCode))
        const isHydrateCheck = reqUrl.includes('/auth/me')

        if (isExplicitTermination || !isHydrateCheck) {
          window.dispatchEvent(
            new CustomEvent('jeevan:session-terminated', {
              detail: {
                code: errorCode ?? 'UNAUTHENTICATED',
                message: errorMessage ?? 'Sesi Anda telah berakhir. Silakan login kembali.',
              },
            }),
          )
        }
      }
    }

    if (
      status === 403 &&
      errorCode &&
      POS_DEVICE_BLOCK_CODES.has(errorCode) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(
        new CustomEvent('jeevan:pos-device-blocked', {
          detail: {
            code: errorCode,
            message: errorMessage ?? 'Perangkat kasir belum terdaftar atau akses dibatasi.',
            device: error.response?.data?.error?.details?.device ?? null,
          },
        }),
      )
    }

    if (
      status === 423 &&
      errorCode === 'POS_PIN_LOCKED' &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new CustomEvent('jeevan:pos-pin-locked'))
    }
    return Promise.reject(error)
  }
)

export default api