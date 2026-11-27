import { onMounted, onUnmounted, ref, watch, type ComputedRef } from 'vue'
import { salesService } from '../../../services/sales.service'

export type PosLockReason = 'entry' | 'idle' | 'manual' | null

export const POS_IDLE_TIMEOUT_MS = 10 * 60 * 1000 // 10 menit

const ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'touchstart',
  'wheel',
  'pointerdown',
] as const

export function usePosLock(options: { isPinEnabled: ComputedRef<boolean> }) {
  const isLocked = ref(false)
  const lockReason = ref<PosLockReason>(null)

  let lastActivityAt = Date.now()
  let lastRecordedAt = 0
  let idleCheckTimer: ReturnType<typeof setInterval> | null = null

  function lockNow(reason: Exclude<PosLockReason, null> = 'manual', syncServer = true) {
    if (!options.isPinEnabled.value) return
    isLocked.value = true
    lockReason.value = reason

    if (syncServer) {
      void salesService.lockPosPin().catch(() => {
        // Server tetap memiliki timeout idle 10 menit independen jika request gagal
      })
    }
  }

  function unlock() {
    isLocked.value = false
    lockReason.value = null
    lastActivityAt = Date.now()
  }

  function recordActivity() {
    if (!options.isPinEnabled.value || isLocked.value) return
    const now = Date.now()
    if (now - lastRecordedAt < 1000) return
    lastRecordedAt = now
    lastActivityAt = now
  }

  function checkIdleTimeout() {
    if (!options.isPinEnabled.value || isLocked.value) return
    if (Date.now() - lastActivityAt >= POS_IDLE_TIMEOUT_MS) {
      lockNow('idle', true)
    }
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      checkIdleTimeout()
    }
  }

  function handleServerLockEvent() {
    if (!options.isPinEnabled.value) return
    if (!isLocked.value) {
      lockNow('idle', false)
    }
  }

  watch(
    () => options.isPinEnabled.value,
    (enabled) => {
      if (!enabled) {
        unlock()
      } else {
        lastActivityAt = Date.now()
      }
    },
  )

  onMounted(() => {
    lastActivityAt = Date.now()

    if (options.isPinEnabled.value) {
      lockNow('entry', true)
    }

    for (const evt of ACTIVITY_EVENTS) {
      window.addEventListener(evt, recordActivity, { passive: true })
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('jeevan:pos-pin-locked', handleServerLockEvent)

    idleCheckTimer = setInterval(checkIdleTimeout, 15_000)
  })

  onUnmounted(() => {
    for (const evt of ACTIVITY_EVENTS) {
      window.removeEventListener(evt, recordActivity)
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('jeevan:pos-pin-locked', handleServerLockEvent)
    if (idleCheckTimer) {
      clearInterval(idleCheckTimer)
      idleCheckTimer = null
    }
  })

  return {
    isLocked,
    lockReason,
    lockNow,
    unlock,
  }
}
