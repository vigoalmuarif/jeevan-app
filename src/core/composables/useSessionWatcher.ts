import { onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { useAuthStore } from '@/core/stores/auth.store'
import { useMerchantStore } from '@/core/stores/merchant.store'
import type { AuthPosDevice } from '@/core/types/auth.types'
import { authService } from '@/modules/auth/services/auth.service'

const AUTH_CHANNEL_NAME = 'jeevan_auth_session'

interface SessionTerminatedDetail {
  code?: string
  message?: string
}

interface UseSessionWatcherOptions {
  intervalMs?: number
  onDeviceUpdate?: (device: AuthPosDevice) => void
  onBeforeRedirect?: () => void
}

let isHandlingTermination = false

export function broadcastSessionLogout(reason = 'logged_out'): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return
  try {
    const ch = new BroadcastChannel(AUTH_CHANNEL_NAME)
    ch.postMessage({ type: 'logout', reason })
    ch.close()
  } catch {
    // ignore unsupported channel errors
  }
}

function mapCodeToReason(code?: string): string {
  switch (code) {
    case 'SESSION_REPLACED':
      return 'session_replaced'
    case 'SESSION_FORCE_LOGGED_OUT':
      return 'force_logged_out'
    case 'ACCOUNT_DISABLED':
      return 'account_disabled'
    default:
      return 'session_expired'
  }
}

export function useSessionWatcher(options: UseSessionWatcherOptions = {}) {
  const router = useRouter()
  const authStore = useAuthStore()
  const merchantStore = useMerchantStore()

  const intervalMs = options.intervalMs ?? 60_000
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let channel: BroadcastChannel | null = null
  let checking = false

  async function terminateAndRedirect(code?: string, message?: string, broadcast = true) {
    if (isHandlingTermination || !authStore.isAuthenticated) return
    isHandlingTermination = true

    try {
      options.onBeforeRedirect?.()
      const reason = mapCodeToReason(code)
      if (broadcast) {
        broadcastSessionLogout(reason)
      }

      authStore.clear()
      merchantStore.clear()

      if (message) {
        toast.warning(message, { duration: 6000 })
      }

      await router.replace({
        name: 'auth.login',
        query: { reason },
      })
    } finally {
      setTimeout(() => {
        isHandlingTermination = false
      }, 1500)
    }
  }

  async function checkSessionNow() {
    if (checking || isHandlingTermination || !authStore.isAuthenticated) return
    if (typeof document !== 'undefined' && document.hidden) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    checking = true
    try {
      const res = await authService.sessionCheck()
      if (res.data?.pos_device) {
        authStore.setPosDevice(res.data.pos_device)
        options.onDeviceUpdate?.(res.data.pos_device)
      }
    } catch {
      // 401 ditangani oleh axios interceptor -> jeevan:session-terminated
    } finally {
      checking = false
    }
  }

  function handleTerminatedEvent(event: Event) {
    const custom = event as CustomEvent<SessionTerminatedDetail>
    const detail = custom.detail ?? {}
    void terminateAndRedirect(detail.code, detail.message, true)
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      void checkSessionNow()
    }
  }

  function handleWindowFocus() {
    void checkSessionNow()
  }

  onMounted(() => {
    window.addEventListener('jeevan:session-terminated', handleTerminatedEvent)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleWindowFocus)

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME)
        channel.onmessage = (event: MessageEvent<{ type?: string; reason?: string }>) => {
          if (event.data?.type === 'logout' && authStore.isAuthenticated) {
            const reason = event.data.reason ?? 'session_replaced'
            const code =
              reason === 'session_replaced'
                ? 'SESSION_REPLACED'
                : reason === 'force_logged_out'
                  ? 'SESSION_FORCE_LOGGED_OUT'
                  : reason === 'account_disabled'
                    ? 'ACCOUNT_DISABLED'
                    : 'UNAUTHENTICATED'
            void terminateAndRedirect(code, undefined, false)
          }
        }
      } catch {
        channel = null
      }
    }

    pollTimer = setInterval(() => {
      void checkSessionNow()
    }, intervalMs)
  })

  onUnmounted(() => {
    window.removeEventListener('jeevan:session-terminated', handleTerminatedEvent)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('focus', handleWindowFocus)
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (channel) {
      channel.close()
      channel = null
    }
  })

  return {
    checkSessionNow,
  }
}
