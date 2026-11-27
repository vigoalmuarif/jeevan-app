import { onMounted, onUnmounted, ref } from 'vue'

export function usePosShortcuts(handlers: {
  isAnyModalOpen: () => boolean
  isShortcutOpen: () => boolean
  toggleShortcut: () => void
  isMobileCartOpen: () => boolean
  closeMobileCart: () => void
  isCheckoutOpen: () => boolean
  hasCartItems: () => boolean
  onFocusSearch: () => void
  onOpenCheckout: () => void
  onOpenHold: () => void
  onOpenHeldList: () => void
  onSubmitCheckout: () => void
  onSyncStocks: () => void
  onBarcodeScanned: (code: string) => void
  onLockPos?: () => void
}) {
  const isFullscreen = ref(false)
  const isOffline = ref(typeof navigator !== 'undefined' ? !navigator.onLine : false)

  // Global USB barcode scanner buffer (captures fast keystrokes < 80ms + Enter when not focused in an input)
  let barcodeBuffer = ''
  let lastBarcodeKeyAt = 0
  let barcodeResetTimer: ReturnType<typeof setTimeout> | null = null

  function resetBarcodeBuffer() {
    barcodeBuffer = ''
    lastBarcodeKeyAt = 0
    if (barcodeResetTimer) {
      clearTimeout(barcodeResetTimer)
      barcodeResetTimer = null
    }
  }

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
  }

  function handleBeforeUnload(e: BeforeUnloadEvent) {
    if (handlers.hasCartItems()) {
      e.preventDefault()
      e.returnValue = ''
    }
  }

  function handleFullscreenChange() {
    isFullscreen.value = Boolean(document.fullscreenElement)
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      // ignore if browser blocks fullscreen
    }
  }

  function handleVisibilityChange() {
    if (!document.hidden && !isOffline.value) {
      handlers.onSyncStocks()
    }
  }

  function handleOnline() {
    isOffline.value = false
    handlers.onSyncStocks()
  }

  function handleOffline() {
    isOffline.value = true
  }

  function handlePosKeydown(e: KeyboardEvent) {
    const anyModalOpen = handlers.isAnyModalOpen()

    if (e.key === 'Escape' && handlers.isMobileCartOpen() && !anyModalOpen) {
      e.preventDefault()
      handlers.closeMobileCart()
      return
    }

    if (e.key === 'F1') {
      e.preventDefault()
      if (!anyModalOpen || handlers.isShortcutOpen()) {
        handlers.toggleShortcut()
      }
      return
    }

    if (e.key === 'F2') {
      e.preventDefault()
      if (!anyModalOpen) handlers.onFocusSearch()
      return
    }

    if (e.key === 'F4') {
      e.preventDefault()
      if (!anyModalOpen && handlers.hasCartItems()) handlers.onOpenCheckout()
      return
    }

    if (e.key === 'F8') {
      e.preventDefault()
      if (!anyModalOpen && handlers.hasCartItems()) handlers.onOpenHold()
      return
    }

    if (e.key === 'F9') {
      e.preventDefault()
      if (!anyModalOpen) handlers.onOpenHeldList()
      return
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'l') {
      if (!anyModalOpen && handlers.onLockPos) {
        e.preventDefault()
        handlers.onLockPos()
      }
      return
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && handlers.isCheckoutOpen()) {
      e.preventDefault()
      handlers.onSubmitCheckout()
      return
    }

    // Global barcode scanner capture when no modal is open and cursor is not in a form input
    if (anyModalOpen || isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) {
      return
    }

    const now = Date.now()
    if (e.key === 'Enter') {
      if (barcodeBuffer.length >= 3 && now - lastBarcodeKeyAt <= 150) {
        e.preventDefault()
        const scanned = barcodeBuffer.trim()
        resetBarcodeBuffer()
        if (scanned) {
          handlers.onBarcodeScanned(scanned)
        }
      } else {
        resetBarcodeBuffer()
      }
      return
    }

    if (e.key.length === 1) {
      if (lastBarcodeKeyAt > 0 && now - lastBarcodeKeyAt > 80) {
        barcodeBuffer = ''
      }
      barcodeBuffer += e.key
      lastBarcodeKeyAt = now
      if (barcodeResetTimer) clearTimeout(barcodeResetTimer)
      barcodeResetTimer = setTimeout(resetBarcodeBuffer, 160)
    }
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('keydown', handlePosKeydown)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('beforeunload', handleBeforeUnload)
  })

  onUnmounted(() => {
    resetBarcodeBuffer()
    document.removeEventListener('fullscreenchange', handleFullscreenChange)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('keydown', handlePosKeydown)
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('offline', handleOffline)
    window.removeEventListener('beforeunload', handleBeforeUnload)
  })

  return {
    isFullscreen,
    isOffline,
    toggleFullscreen,
  }
}
