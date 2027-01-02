import type { LocalPrinterSettings } from '@/modules/settings/types/print-template.types'

const STORAGE_KEY = 'jeevan_pos_local_printer_v1'

export const DEFAULT_LOCAL_PRINTER_SETTINGS: LocalPrinterSettings = {
  mode: 'browser_iframe',
  paper_override: 'inherit',
  auto_print_override: 'inherit',
  serial_baud_rate: 9600,
  bridge_url: 'http://127.0.0.1:9191',
  bridge_receipt_printer: '',
  bridge_kot_printer: '',
  open_cash_drawer_local: true,
}

export function loadLocalPrinterSettings(): LocalPrinterSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_LOCAL_PRINTER_SETTINGS }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_LOCAL_PRINTER_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<LocalPrinterSettings>
    return {
      ...DEFAULT_LOCAL_PRINTER_SETTINGS,
      ...parsed,
    }
  } catch {
    return { ...DEFAULT_LOCAL_PRINTER_SETTINGS }
  }
}

export function saveLocalPrinterSettings(settings: LocalPrinterSettings): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Mode 1: Isolated hidden iframe print.
 * Cleanly prints standalone HTML without Tailwind/Dialog interference.
 * With Chrome/Edge --kiosk-printing, this prints 100% silently.
 */
export function printHtmlViaIframe(html: string, copies = 1): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Lingkungan browser tidak tersedia untuk mencetak.'))
      return
    }

    const runCopy = (remaining: number) => {
      const iframe = document.createElement('iframe')
      iframe.style.position = 'fixed'
      iframe.style.right = '0'
      iframe.style.bottom = '0'
      iframe.style.width = '0'
      iframe.style.height = '0'
      iframe.style.border = '0'
      iframe.style.visibility = 'hidden'
      iframe.setAttribute('aria-hidden', 'true')
      document.body.appendChild(iframe)

      const cleanup = () => {
        window.setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe)
          }
          if (remaining > 1) {
            runCopy(remaining - 1)
          } else {
            resolve()
          }
        }, 350)
      }

      try {
        const win = iframe.contentWindow
        const doc = win?.document
        if (!win || !doc) {
          iframe.remove()
          reject(new Error('Gagal membuat frame cetakan.'))
          return
        }

        doc.open()
        doc.write(html)
        doc.close()

        let printed = false
        const trigger = () => {
          if (printed) return
          printed = true
          try {
            win.onafterprint = cleanup
            win.focus()
            win.print()
            // Fallback cleanup if onafterprint never fires
            window.setTimeout(cleanup, 1500)
          } catch (err) {
            iframe.remove()
            reject(err instanceof Error ? err : new Error('Gagal memanggil dialog cetak browser.'))
          }
        }

        iframe.onload = trigger
        window.setTimeout(trigger, 250)
      } catch (err) {
        iframe.remove()
        reject(err instanceof Error ? err : new Error('Gagal memproses dokumen cetakan.'))
      }
    }

    runCopy(Math.max(1, Math.min(5, copies)))
  })
}

// Minimal runtime typings for WebSerial & WebUSB (no extra @types packages required)
interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>
  close(): Promise<void>
  readable: unknown
  writable: WritableStream<Uint8Array> | null
}

interface UsbDeviceLike {
  productName?: string
  opened: boolean
  open(): Promise<void>
  selectConfiguration(configurationValue: number): Promise<void>
  claimInterface(interfaceNumber: number): Promise<void>
  transferOut(endpointNumber: number, data: BufferSource): Promise<unknown>
  configuration?: {
    interfaces: Array<{
      interfaceNumber: number
      alternate: {
        endpoints: Array<{ direction: string; endpointNumber: number }>
      }
    }>
  }
}

interface NavigatorWithHardware extends Navigator {
  serial?: {
    requestPort(): Promise<SerialPortLike>
    getPorts(): Promise<SerialPortLike[]>
  }
  usb?: {
    requestDevice(options: { filters: Array<Record<string, number>> }): Promise<UsbDeviceLike>
    getDevices(): Promise<UsbDeviceLike[]>
  }
}

let activeSerialPort: SerialPortLike | null = null
let activeUsbDevice: UsbDeviceLike | null = null

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHardware).serial)
}

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHardware).usb)
}

export function hasActiveSerialConnection(): boolean {
  return activeSerialPort !== null
}

export function hasActiveUsbConnection(): boolean {
  return activeUsbDevice !== null && activeUsbDevice.opened
}

export async function connectSerialPrinter(baudRate = 9600): Promise<void> {
  const nav = navigator as NavigatorWithHardware
  if (!nav.serial) {
    throw new Error('Browser ini tidak mendukung WebSerial. Gunakan Chrome/Edge versi terbaru.')
  }
  const port = await nav.serial.requestPort()
  if (!port.writable) {
    await port.open({ baudRate })
  }
  activeSerialPort = port
}

export async function sendEscPosViaSerial(bytes: Uint8Array, baudRate = 9600): Promise<void> {
  const nav = navigator as NavigatorWithHardware
  if (!nav.serial) {
    throw new Error('WebSerial tidak didukung pada browser ini.')
  }

  if (!activeSerialPort) {
    const existing = await nav.serial.getPorts()
    if (existing.length > 0) {
      activeSerialPort = existing[0]!
    } else {
      throw new Error('Printer WebSerial belum terhubung. Hubungkan lewat menu Pengaturan Printer.')
    }
  }

  if (!activeSerialPort.writable) {
    await activeSerialPort.open({ baudRate })
  }

  const writer = activeSerialPort.writable?.getWriter()
  if (!writer) {
    throw new Error('Port serial printer tidak dapat ditulis.')
  }

  try {
    await writer.write(bytes)
  } finally {
    writer.releaseLock()
  }
}

export async function connectUsbPrinter(): Promise<string> {
  const nav = navigator as NavigatorWithHardware
  if (!nav.usb) {
    throw new Error('Browser ini tidak mendukung WebUSB. Gunakan Chrome/Edge versi terbaru.')
  }
  // Filter classCode 7 = Printer
  const device = await nav.usb.requestDevice({ filters: [{ classCode: 7 }] })
  if (!device.opened) {
    await device.open()
  }
  if (!device.configuration) {
    await device.selectConfiguration(1)
  }
  const iface = device.configuration?.interfaces[0]
  if (iface) {
    await device.claimInterface(iface.interfaceNumber)
  }
  activeUsbDevice = device
  return device.productName || 'Printer Thermal USB'
}

export async function sendEscPosViaUsb(bytes: Uint8Array): Promise<void> {
  const nav = navigator as NavigatorWithHardware
  if (!nav.usb) {
    throw new Error('WebUSB tidak didukung pada browser ini.')
  }

  if (!activeUsbDevice) {
    const existing = await nav.usb.getDevices()
    if (existing.length > 0) {
      activeUsbDevice = existing[0]!
    } else {
      throw new Error('Printer WebUSB belum terhubung. Hubungkan lewat menu Pengaturan Printer.')
    }
  }

  if (!activeUsbDevice.opened) {
    await activeUsbDevice.open()
  }
  if (!activeUsbDevice.configuration) {
    await activeUsbDevice.selectConfiguration(1)
  }

  const iface = activeUsbDevice.configuration?.interfaces[0]
  if (!iface) {
    throw new Error('Interface printer USB tidak ditemukan.')
  }
  await activeUsbDevice.claimInterface(iface.interfaceNumber)

  const outEndpoint = iface.alternate.endpoints.find((ep) => ep.direction === 'out')
  if (!outEndpoint) {
    throw new Error('Endpoint output printer USB tidak ditemukan.')
  }

  const payload = new Uint8Array(bytes.byteLength)
  payload.set(bytes)
  await activeUsbDevice.transferOut(outEndpoint.endpointNumber, payload)
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return window.btoa(binary)
}

/**
 * Mode 3: Local Print Bridge HTTP adapter (e.g., local print agent on 127.0.0.1:9191).
 */
export async function sendToLocalPrintBridge(params: {
  bridgeUrl: string
  printerName?: string
  escposBytes?: Uint8Array
  html?: string
  copies?: number
  jobType: 'receipt' | 'kot' | 'invoice' | 'test'
}): Promise<void> {
  const baseUrl = params.bridgeUrl.replace(/\/+$/, '')
  if (!baseUrl.startsWith('http://127.0.0.1') && !baseUrl.startsWith('http://localhost') && !baseUrl.startsWith('https://')) {
    throw new Error('URL Local Print Bridge harus menunjuk ke localhost / 127.0.0.1 atau HTTPS.')
  }

  const response = await fetch(`${baseUrl}/print`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      job_type: params.jobType,
      printer: params.printerName || null,
      copies: params.copies ?? 1,
      escpos_base64: params.escposBytes ? uint8ToBase64(params.escposBytes) : null,
      html: params.html ?? null,
    }),
  })

  if (!response.ok) {
    throw new Error(`Local Print Bridge menolak permintaan (HTTP ${response.status}).`)
  }
}

export async function pingLocalPrintBridge(bridgeUrl: string): Promise<boolean> {
  const baseUrl = bridgeUrl.replace(/\/+$/, '')
  try {
    const res = await fetch(`${baseUrl}/health`, { method: 'GET' })
    return res.ok
  } catch {
    return false
  }
}
