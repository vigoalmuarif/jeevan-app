<script setup lang="ts">
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  CheckmarkCircle02Icon,
  PrinterIcon,
  UsbConnected01Icon,
  Wifi01Icon,
} from '@hugeicons/core-free-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { usePrintEngine } from '@/core/printing/usePrintEngine'
import type {
  LocalPrinterMode,
  ResolvedPrintTemplate,
} from '@/modules/settings/types/print-template.types'

const props = defineProps<{
  open: boolean
  branchName?: string
  resolvedReceipt?: ResolvedPrintTemplate | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const {
  localSettings,
  printing,
  updateLocalSettings,
  testPrint,
  connectSerialPrinter,
  connectUsbPrinter,
  pingLocalPrintBridge,
  isWebSerialSupported,
  isWebUsbSupported,
  hasActiveSerialConnection,
  hasActiveUsbConnection,
} = usePrintEngine()

const connectingHardware = ref(false)
const bridgeStatus = ref<'idle' | 'ok' | 'error'>('idle')
const usbDeviceName = ref<string>('')

const modeOptions: Array<{ value: LocalPrinterMode; label: string; desc: string }> = [
  {
    value: 'browser_iframe',
    label: 'Mode 1 — Browser Auto-Print (Direkomendasikan)',
    desc: 'Zero-setup, jalan di semua printer. Jalankan Chrome/Edge dengan --kiosk-printing untuk silent print tanpa pop-up.',
  },
  {
    value: 'web_serial',
    label: 'Mode 2A — Direct ESC/POS (WebSerial / Bluetooth COM)',
    desc: 'Silent print langsung via port serial/Bluetooth + auto-cut & buka laci kasir.',
  },
  {
    value: 'web_usb',
    label: 'Mode 2B — Direct ESC/POS (WebUSB)',
    desc: 'Silent print langsung ke printer thermal USB + auto-cut & buka laci kasir.',
  },
  {
    value: 'local_bridge',
    label: 'Mode 3 — Local Print Bridge (Multi-Printer LAN)',
    desc: 'Kirim ke service bridge lokal (127.0.0.1) untuk routing ke beberapa printer IP/LAN sekaligus.',
  },
  {
    value: 'manual_preview',
    label: 'Manual Preview (Tampilkan Modal Struk)',
    desc: 'Nonaktifkan auto-print; tampilkan modal pratinjau struk setiap selesai pembayaran.',
  },
]

const selectedModeMeta = computed(() =>
  modeOptions.find((m) => m.value === localSettings.value.mode) ?? modeOptions[0]!,
)

const serialConnected = computed(() => hasActiveSerialConnection())
const usbConnected = computed(() => hasActiveUsbConnection())

async function handleConnectSerial() {
  connectingHardware.value = true
  try {
    await connectSerialPrinter(localSettings.value.serial_baud_rate)
    toast.success('Port serial printer berhasil terhubung.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghubungkan printer WebSerial.')
  } finally {
    connectingHardware.value = false
  }
}

async function handleConnectUsb() {
  connectingHardware.value = true
  try {
    const name = await connectUsbPrinter()
    usbDeviceName.value = name
    toast.success(`Printer USB "${name}" berhasil terhubung.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghubungkan printer WebUSB.')
  } finally {
    connectingHardware.value = false
  }
}

async function handleCheckBridge() {
  connectingHardware.value = true
  bridgeStatus.value = 'idle'
  try {
    const ok = await pingLocalPrintBridge(localSettings.value.bridge_url)
    bridgeStatus.value = ok ? 'ok' : 'error'
    if (ok) {
      toast.success('Local Print Bridge merespons dengan normal.')
    } else {
      toast.error('Local Print Bridge tidak terjangkau. Pastikan agent berjalan di PC kasir.')
    }
  } finally {
    connectingHardware.value = false
  }
}

async function handleTestPrint() {
  await testPrint(props.branchName || 'Jeevan POS')
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="p-0 gap-0 overflow-hidden sm:max-w-lg max-h-[90vh] flex flex-col"
      @interact-outside.prevent
    >
      <DialogHeader class="px-6 pt-6 pb-4 pr-12 border-b bg-muted/20 shrink-0">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <HugeiconsIcon :icon="PrinterIcon" class="size-5 text-primary" aria-hidden="true" />
          <span>Pengaturan Printer & Auto-Print Perangkat</span>
        </DialogTitle>
        <DialogDescription class="text-xs">
          Pengaturan ini disimpan khusus untuk perangkat kasir ini tanpa mengubah template cabang.
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5 space-y-5 min-h-0">
        <!-- Info Template Cabang Aktif -->
        <div
          v-if="resolvedReceipt"
          class="rounded-lg border bg-muted/30 p-3 text-xs space-y-1"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-foreground">Template Aktif Cabang</span>
            <Badge variant="secondary" class="text-[10px]">
              {{ resolvedReceipt.paper_size }} · {{ resolvedReceipt.layout_variant }}
            </Badge>
          </div>
          <p class="text-muted-foreground">
            {{ resolvedReceipt.template_name }}
            <span class="ml-1">
              ({{ resolvedReceipt.config.behavior.auto_print ? 'Auto-Print Aktif' : 'Auto-Print Nonaktif' }})
            </span>
          </p>
        </div>

        <!-- Mode Printer -->
        <div class="space-y-2">
          <Label class="text-xs font-semibold">Mode Printer Perangkat</Label>
          <Select
            :model-value="localSettings.mode"
            @update:model-value="(val) => updateLocalSettings({ mode: val as LocalPrinterMode })"
          >
            <SelectTrigger class="w-full text-xs">
              <SelectValue placeholder="Pilih Mode Printer" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in modeOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
          <p class="text-[11px] text-muted-foreground leading-relaxed">
            {{ selectedModeMeta.desc }}
          </p>
        </div>

        <!-- Mode 2A: WebSerial Controls -->
        <div
          v-if="localSettings.mode === 'web_serial'"
          class="rounded-lg border p-3.5 space-y-3 bg-card"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <HugeiconsIcon :icon="UsbConnected01Icon" class="size-4 text-primary" aria-hidden="true" />
              <span class="text-xs font-semibold">Koneksi WebSerial</span>
            </div>
            <Badge :variant="serialConnected ? 'default' : 'outline'" class="text-[10px]">
              {{ serialConnected ? 'Terhubung' : 'Belum Terhubung' }}
            </Badge>
          </div>

          <div class="grid grid-cols-2 gap-3 items-end">
            <div class="space-y-1.5">
              <Label class="text-[11px]">Baud Rate</Label>
              <Select
                :model-value="String(localSettings.serial_baud_rate)"
                @update:model-value="(val) => updateLocalSettings({ serial_baud_rate: Number(val) })"
              >
                <SelectTrigger class="w-full h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="9600">9600 (Standar)</SelectItem>
                  <SelectItem value="19200">19200</SelectItem>
                  <SelectItem value="38400">38400</SelectItem>
                  <SelectItem value="115200">115200</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              variant="outline"
              class="h-8 text-xs"
              :disabled="!isWebSerialSupported() || connectingHardware"
              @click="handleConnectSerial"
            >
              Pilih Port Serial
            </Button>
          </div>
          <p v-if="!isWebSerialSupported()" class="text-[11px] text-destructive">
            Browser ini tidak mendukung WebSerial. Gunakan Chrome atau Microsoft Edge desktop.
          </p>
        </div>

        <!-- Mode 2B: WebUSB Controls -->
        <div
          v-if="localSettings.mode === 'web_usb'"
          class="rounded-lg border p-3.5 space-y-3 bg-card"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <HugeiconsIcon :icon="UsbConnected01Icon" class="size-4 text-primary" aria-hidden="true" />
              <span class="text-xs font-semibold">Koneksi WebUSB</span>
            </div>
            <Badge :variant="usbConnected ? 'default' : 'outline'" class="text-[10px]">
              {{ usbConnected ? (usbDeviceName || 'Terhubung') : 'Belum Terhubung' }}
            </Badge>
          </div>
          <Button
            size="sm"
            variant="outline"
            class="h-8 text-xs w-full"
            :disabled="!isWebUsbSupported() || connectingHardware"
            @click="handleConnectUsb"
          >
            Hubungkan Printer Thermal USB
          </Button>
          <p v-if="!isWebUsbSupported()" class="text-[11px] text-destructive">
            Browser ini tidak mendukung WebUSB. Gunakan Chrome atau Microsoft Edge.
          </p>
        </div>

        <!-- Mode 3: Local Bridge Controls -->
        <div
          v-if="localSettings.mode === 'local_bridge'"
          class="rounded-lg border p-3.5 space-y-3 bg-card"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <HugeiconsIcon :icon="Wifi01Icon" class="size-4 text-primary" aria-hidden="true" />
              <span class="text-xs font-semibold">Konfigurasi Local Print Bridge</span>
            </div>
            <Badge
              v-if="bridgeStatus !== 'idle'"
              :variant="bridgeStatus === 'ok' ? 'default' : 'destructive'"
              class="text-[10px]"
            >
              {{ bridgeStatus === 'ok' ? 'Online' : 'Offline' }}
            </Badge>
          </div>

          <div class="space-y-1.5">
            <Label class="text-[11px]">URL Bridge Lokal</Label>
            <div class="flex gap-2">
              <Input
                :model-value="localSettings.bridge_url"
                placeholder="http://127.0.0.1:9191"
                class="h-8 text-xs"
                @update:model-value="(val) => updateLocalSettings({ bridge_url: String(val) })"
              />
              <Button
                size="sm"
                variant="outline"
                class="h-8 text-xs shrink-0"
                :disabled="connectingHardware"
                @click="handleCheckBridge"
              >
                Cek Koneksi
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <Label class="text-[11px]">Nama Printer Kasir (opsional)</Label>
              <Input
                :model-value="localSettings.bridge_receipt_printer"
                placeholder="Default OS / EPSON-TM"
                class="h-8 text-xs"
                @update:model-value="(val) => updateLocalSettings({ bridge_receipt_printer: String(val) })"
              />
            </div>
            <div class="space-y-1.5">
              <Label class="text-[11px]">Nama Printer Dapur / KOT</Label>
              <Input
                :model-value="localSettings.bridge_kot_printer"
                placeholder="LAN-KITCHEN-1"
                class="h-8 text-xs"
                @update:model-value="(val) => updateLocalSettings({ bridge_kot_printer: String(val) })"
              />
            </div>
          </div>
        </div>

        <!-- Override Kertas & Auto-Print Lokal -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-1.5">
            <Label class="text-xs font-semibold">Ukuran Kertas Perangkat</Label>
            <Select
              :model-value="localSettings.paper_override"
              @update:model-value="(val) => updateLocalSettings({ paper_override: val as typeof localSettings.paper_override })"
            >
              <SelectTrigger class="w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Ikuti Template Cabang</SelectItem>
                <SelectItem value="80mm">Thermal 80mm</SelectItem>
                <SelectItem value="58mm">Thermal 58mm</SelectItem>
                <SelectItem value="a5_landscape">Nota A5 Landscape</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-1.5">
            <Label class="text-xs font-semibold">Perilaku Auto-Print</Label>
            <Select
              :model-value="localSettings.auto_print_override"
              @update:model-value="(val) => updateLocalSettings({ auto_print_override: val as typeof localSettings.auto_print_override })"
            >
              <SelectTrigger class="w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Ikuti Template Cabang</SelectItem>
                <SelectItem value="always_on">Selalu Auto-Print</SelectItem>
                <SelectItem value="always_off">Nonaktif (Buka Modal)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <!-- Laci Kasir -->
        <div class="flex items-center justify-between gap-3 rounded-lg border p-3">
          <div class="space-y-0.5">
            <p class="text-xs font-semibold">Buka Laci Kasir Otomatis (Cash Drawer)</p>
            <p class="text-[11px] text-muted-foreground">
              Kirim sinyal buka laci saat pembayaran tunai selesai (aktif pada mode ESC/POS & Bridge).
            </p>
          </div>
          <Switch
            :model-value="localSettings.open_cash_drawer_local"
            @update:model-value="(val) => updateLocalSettings({ open_cash_drawer_local: Boolean(val) })"
          />
        </div>
      </div>

      <DialogFooter class="mx-0 mb-0 px-6 py-3.5 rounded-none border-t bg-muted/30 shrink-0 flex flex-row items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          class="h-9 text-xs"
          :disabled="printing"
          @click="handleTestPrint"
        >
          <HugeiconsIcon :icon="PrinterIcon" class="size-4 mr-1.5" aria-hidden="true" />
          {{ printing ? 'Mencetak...' : 'Tes Cetak' }}
        </Button>
        <Button size="sm" class="h-9 px-4 text-xs" @click="emit('update:open', false)">
          <HugeiconsIcon :icon="CheckmarkCircle02Icon" class="size-4 mr-1.5" aria-hidden="true" />
          Selesai
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
