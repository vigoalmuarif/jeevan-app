<script setup lang="ts">
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  ArrowLeftRight,
  ChevronsUpDown,
  Clock,
  Keyboard,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  PauseCircle,
  ReceiptText,
  ShieldCheck,
  Store,
  Sun,
} from '@lucide/vue'
import { HugeiconsIcon } from '@hugeicons/vue'
import { ComputerCheckIcon, PrinterIcon } from '@hugeicons/core-free-icons'
import MerchantLogo from '@/components/MerchantLogo.vue'
import type { AuthPosDevice } from '@/core/types/auth.types'
import type {
  CashierShift,
  CashierShiftSummary,
  PosBranchOption,
} from '../../../types/sales.types'
import { formatRupiah } from '../../../utils/format'

const props = defineProps<{
  merchantName?: string | null
  merchantLogo?: string | null
  branches: PosBranchOption[]
  selectedBranchId: number | null
  loadingOptions: boolean
  loadingShift: boolean
  loadingHeld?: boolean
  heldCount: number
  activeShift: CashierShift | null
  activeShiftSummary: CashierShiftSummary | null
  isDarkMode: boolean
  isFullscreen: boolean
  posPinEnabled?: boolean
  currentDevice?: AuthPosDevice | null
  branchLocked?: boolean
  hasLastTransaction?: boolean
  autoPrintActive?: boolean
  customerDisplayPaired?: boolean
  userName: string
  userRole: string
  userSubtitle: string
  userAvatar?: string | null
  userInitials: string
}>()

const emit = defineEmits<{
  (e: 'select-branch', branchId: number | null): void
  (e: 'open-held'): void
  (e: 'open-shift'): void
  (e: 'open-cash-movement'): void
  (e: 'open-shift-transactions'): void
  (e: 'open-close-shift'): void
  (e: 'toggle-color-mode'): void
  (e: 'toggle-fullscreen'): void
  (e: 'lock-pos'): void
  (e: 'open-pin-settings'): void
  (e: 'open-printer-settings'): void
  (e: 'open-customer-display'): void
  (e: 'reprint-last'): void
  (e: 'open-backoffice'): void
  (e: 'open-shortcuts'): void
  (e: 'logout'): void
}>()

const branchSelectValue = computed({
  get: () => (props.selectedBranchId ? String(props.selectedBranchId) : ''),
  set: (val: string) => {
    emit('select-branch', val ? Number(val) : null)
  },
})
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-2.5 shrink-0">
    <div class="flex flex-wrap items-center gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <MerchantLogo
          :src="merchantLogo"
          :name="merchantName"
          size="md"
        />
        <div class="flex flex-col justify-center min-w-0">
          <h1 class="text-sm font-semibold leading-tight tracking-tight text-foreground truncate max-w-[180px] sm:max-w-[240px]">
            {{ merchantName || 'Point of Sale' }}
          </h1>
          <p class="text-[11px] font-medium leading-none text-muted-foreground mt-1">
            Point of Sale
          </p>
        </div>
      </div>

      <Separator orientation="vertical" class="hidden sm:block h-6" />

      <Skeleton v-if="loadingOptions" class="h-8 w-[210px] rounded-md" />
      <Select v-else v-model="branchSelectValue" :disabled="Boolean(branchLocked)">
        <SelectTrigger
          class="h-8 w-[210px] text-xs bg-background"
          :title="branchLocked ? 'Cabang dikunci mengikuti perangkat kasir terdaftar' : 'Pilih Cabang'"
        >
          <Store class="w-3.5 h-3.5 mr-1.5 text-muted-foreground shrink-0" />
          <SelectValue placeholder="Pilih Cabang" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem v-for="b in branches" :key="b.id" :value="String(b.id)">
            {{ b.name }}
          </SelectItem>
        </SelectContent>
      </Select>

      <Badge
        v-if="currentDevice?.is_registered && currentDevice.name"
        variant="secondary"
        class="h-7 gap-1.5 px-2.5 text-xs font-medium tabular-nums"
        :title="`Terminal terdaftar: ${currentDevice.name} (${currentDevice.code ?? '-'})`"
      >
        <HugeiconsIcon :icon="ComputerCheckIcon" class="size-3.5 text-primary" aria-hidden="true" />
        <span>{{ currentDevice.name }}</span>
        <span v-if="currentDevice.code" class="text-[10px] text-muted-foreground">({{ currentDevice.code }})</span>
      </Badge>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button
        v-if="hasLastTransaction"
        variant="outline"
        size="sm"
        class="h-8 text-xs"
        title="Cetak Ulang Struk Terakhir"
        @click="emit('reprint-last')"
      >
        <HugeiconsIcon :icon="PrinterIcon" class="size-3.5 mr-1.5" aria-hidden="true" />
        Struk Terakhir
      </Button>

      <Button
        variant="outline"
        size="sm"
        class="h-8 text-xs gap-1.5"
        title="Pengaturan Printer & Auto-Print Perangkat"
        @click="emit('open-printer-settings')"
      >
        <HugeiconsIcon :icon="PrinterIcon" class="size-3.5" aria-hidden="true" />
        <span class="hidden md:inline">Printer</span>
        <span
          class="h-2 w-2 rounded-full shrink-0"
          :class="autoPrintActive ? 'bg-emerald-500' : 'bg-muted-foreground/40'"
        />
      </Button>

      <Button
        variant="outline"
        size="sm"
        class="h-8 text-xs"
        :disabled="loadingOptions || loadingHeld"
        title="Daftar Bill Tertahan (F9)"
        @click="emit('open-held')"
      >
        <PauseCircle class="w-3.5 h-3.5 mr-1.5" />
        Bill Tertahan
        <Badge v-if="!loadingHeld && heldCount > 0" variant="secondary" class="ml-1.5 h-4 px-1.5 text-[10px]">
          {{ heldCount }}
        </Badge>
      </Button>

      <div
        v-if="loadingOptions || loadingShift"
        class="inline-flex items-center gap-2 rounded-full border border-border/80 bg-muted/50 px-3 h-8 text-xs font-medium text-muted-foreground"
        aria-live="polite"
      >
        <Loader2 class="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>Memeriksa shift...</span>
      </div>
      <template v-else-if="activeShift">
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-full border bg-emerald-500/10 border-emerald-500/25 hover:bg-emerald-500/15 px-3 h-8 text-xs font-medium text-emerald-700 dark:text-emerald-400 transition-colors"
              title="Menu Shift Kasir Aktif"
            >
              <span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span class="tabular-nums">{{ activeShift.shift_number }}</span>
              <ChevronsUpDown class="w-3 h-3 opacity-70 shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuLabel class="font-normal">
              <div class="flex flex-col space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] uppercase tracking-wider text-muted-foreground">Shift Aktif</span>
                  <Badge v-if="activeShiftSummary" variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums">
                    {{ activeShiftSummary.completed_transactions }} trx
                  </Badge>
                </div>
                <span class="text-xs font-semibold text-foreground tabular-nums">{{ activeShift.shift_number }}</span>
                <div
                  v-if="activeShiftSummary"
                  class="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60 tabular-nums"
                >
                  <span>Estimasi Kas</span>
                  <span class="font-semibold text-foreground">{{ formatRupiah(activeShiftSummary.expected_cash) }}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem class="text-xs cursor-pointer" @click="emit('open-cash-movement')">
              <ArrowLeftRight class="w-3.5 h-3.5 mr-2" />
              Kas Laci (Masuk / Keluar)
            </DropdownMenuItem>
            <DropdownMenuItem class="text-xs cursor-pointer" @click="emit('open-shift-transactions')">
              <ReceiptText class="w-3.5 h-3.5 mr-2" />
              Transaksi Shift & Cetak Ulang
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              class="text-xs text-destructive focus:text-destructive cursor-pointer"
              @click="emit('open-close-shift')"
            >
              <Clock class="w-3.5 h-3.5 mr-2" />
              Tutup Shift Kasir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </template>
      <template v-else>
        <Button size="sm" class="h-8 text-xs" @click="emit('open-shift')">
          <Clock class="w-3.5 h-3.5 mr-1.5" />
          Buka Shift Kasir
        </Button>
      </template>

      <Separator orientation="vertical" class="hidden sm:block h-5" />

      <Button
        v-if="posPinEnabled"
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-muted-foreground hover:text-foreground"
        title="Kunci Layar POS (Alt+L)"
        @click="emit('lock-pos')"
      >
        <Lock class="w-4 h-4" />
      </Button>

      <Button
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-muted-foreground hover:text-foreground relative"
        :title="customerDisplayPaired ? 'Layar Customer (Tablet Terhubung)' : 'Layar Customer (Dual Screen / Tablet)'"
        @click="emit('open-customer-display')"
      >
        <Monitor class="w-4 h-4" />
        <span
          v-if="customerDisplayPaired"
          class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-background"
        />
      </Button>

      <Button
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-muted-foreground hover:text-foreground"
        :title="isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'"
        @click="emit('toggle-color-mode')"
      >
        <Sun v-if="isDarkMode" class="w-4 h-4" />
        <Moon v-else class="w-4 h-4" />
      </Button>

      <Button
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-muted-foreground hover:text-foreground"
        :title="isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'"
        @click="emit('toggle-fullscreen')"
      >
        <Minimize2 v-if="isFullscreen" class="w-4 h-4" />
        <Maximize2 v-else class="w-4 h-4" />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            variant="ghost"
            size="sm"
            class="h-8 pl-1.5 pr-2 gap-2 rounded-full hover:bg-muted"
            title="Profil & menu akun"
          >
            <Avatar class="h-6 w-6">
              <AvatarImage v-if="userAvatar" :src="userAvatar" :alt="userName" />
              <AvatarFallback class="text-[10px] font-semibold bg-primary/10 text-primary">
                {{ userInitials }}
              </AvatarFallback>
            </Avatar>
            <span class="hidden md:inline-block max-w-[120px] truncate text-xs font-medium text-foreground">
              {{ userName }}
            </span>
            <ChevronsUpDown class="w-3 h-3 text-muted-foreground hidden md:block" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-56">
          <DropdownMenuLabel class="font-normal">
            <div class="flex flex-col space-y-1">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-semibold leading-none truncate">
                  {{ userName }}
                </p>
                <Badge variant="secondary" class="h-4 px-1.5 text-[10px] capitalize shrink-0">
                  {{ userRole }}
                </Badge>
              </div>
              <p class="text-[11px] leading-none text-muted-foreground truncate">
                {{ userSubtitle }}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem class="text-xs cursor-pointer" @click="emit('open-backoffice')">
            <LayoutDashboard class="w-3.5 h-3.5 mr-2" />
            Buka Backoffice
          </DropdownMenuItem>
          <DropdownMenuItem class="text-xs cursor-pointer justify-between" @click="emit('open-pin-settings')">
            <span class="inline-flex items-center">
              <ShieldCheck class="w-3.5 h-3.5 mr-2" />
              Keamanan PIN POS
            </span>
            <Badge
              :variant="posPinEnabled ? 'default' : 'secondary'"
              class="h-4 px-1.5 text-[10px]"
            >
              {{ posPinEnabled ? 'Aktif' : 'Nonaktif' }}
            </Badge>
          </DropdownMenuItem>
          <DropdownMenuItem class="text-xs cursor-pointer" @click="emit('open-shortcuts')">
            <Keyboard class="w-3.5 h-3.5 mr-2" />
            <span>Pintasan Keyboard</span>
            <DropdownMenuShortcut>F1</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            class="text-xs text-destructive focus:text-destructive cursor-pointer"
            @click="emit('logout')"
          >
            <LogOut class="w-3.5 h-3.5 mr-2" />
            Keluar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </header>
</template>
