<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Keyboard, PlayCircle, ShoppingBag, Trash2, UtensilsCrossed } from '@lucide/vue'
import type { SalesTransaction } from '../../../types/sales.types'
import { formatDateTime, formatRupiah } from '../../../utils/format'

const props = defineProps<{
  holdLabelOpen: boolean
  holdLabelInput: string
  holdSubmitting: boolean
  heldListOpen: boolean
  heldTransactions: SalesTransaction[]
  shortcutOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'update:holdLabelOpen', value: boolean): void
  (e: 'update:holdLabelInput', value: string): void
  (e: 'submit-hold'): void
  (e: 'update:heldListOpen', value: boolean): void
  (e: 'resume-held', tx: SalesTransaction): void
  (e: 'request-delete-held', tx: SalesTransaction): void
  (e: 'update:shortcutOpen', value: boolean): void
}>()

const activeTab = ref<'counter' | 'table'>('counter')

const counterHeldTransactions = computed(() =>
  props.heldTransactions.filter((tx) => !tx.dining_table_id),
)

const tableOpenBillTransactions = computed(() =>
  props.heldTransactions.filter((tx) => Boolean(tx.dining_table_id)),
)

const hasTableBills = computed(() => tableOpenBillTransactions.value.length > 0)

const displayedTransactions = computed(() => {
  if (!hasTableBills.value) return counterHeldTransactions.value
  return activeTab.value === 'table'
    ? tableOpenBillTransactions.value
    : counterHeldTransactions.value
})
</script>

<template>
  <!-- Hold Label Dialog -->
  <Dialog :open="holdLabelOpen" @update:open="emit('update:holdLabelOpen', $event)">
    <DialogContent class="sm:max-w-sm p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-1">
        <DialogTitle class="text-base font-semibold">Tahan Transaksi (Hold Bill)</DialogTitle>
        <DialogDescription class="text-xs">
          Transaksi disimpan sementara tanpa memotong stok.
        </DialogDescription>
      </DialogHeader>
      <div class="p-5 space-y-1.5">
        <Label for="hold-label" class="text-xs">Label / Nama Meja / Pelanggan</Label>
        <Input
          id="hold-label"
          :model-value="holdLabelInput"
          class="h-10 bg-background"
          placeholder="Contoh: Meja 05 / Pak Budi"
          @update:model-value="(val) => emit('update:holdLabelInput', String(val ?? ''))"
          @keyup.enter="!holdSubmitting && emit('submit-hold')"
        />
      </div>
      <DialogFooter class="mx-0 mb-0 px-5 py-3.5 rounded-none border-t bg-muted/30 gap-2">
        <Button variant="outline" class="h-9 px-4" @click="emit('update:holdLabelOpen', false)">Batal</Button>
        <Button class="h-9 px-4 font-semibold" :disabled="holdSubmitting" @click="emit('submit-hold')">
          {{ holdSubmitting ? 'Menyimpan...' : 'Simpan Hold Bill' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Held Bills List Dialog -->
  <Dialog :open="heldListOpen" @update:open="emit('update:heldListOpen', $event)">
    <DialogContent class="sm:max-w-lg p-0 gap-0 overflow-hidden max-h-[85vh] flex flex-col">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-2.5 shrink-0">
        <div class="space-y-1">
          <DialogTitle class="text-base font-semibold">Daftar Bill Tertahan</DialogTitle>
          <DialogDescription class="text-xs">
            Pilih bill untuk dilanjutkan ke layar kasir. Hold Bill counter dipisahkan dari Open Bill meja.
          </DialogDescription>
        </div>

        <!-- Clean separation between Counter Hold Bills vs Table Open Bills -->
        <div
          v-if="hasTableBills"
          class="grid grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1 border border-border/60"
        >
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-all"
            :class="
              activeTab === 'counter'
                ? 'bg-background text-foreground shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeTab = 'counter'"
          >
            <ShoppingBag class="w-3.5 h-3.5 shrink-0" />
            <span>Hold Counter</span>
            <Badge variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums">
              {{ counterHeldTransactions.length }}
            </Badge>
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-all"
            :class="
              activeTab === 'table'
                ? 'bg-background text-foreground shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeTab = 'table'"
          >
            <UtensilsCrossed class="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Open Bill Meja</span>
            <Badge variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums">
              {{ tableOpenBillTransactions.length }}
            </Badge>
          </button>
        </div>
      </DialogHeader>
      <div class="flex-1 overflow-y-auto p-5 min-h-0">
        <div v-if="displayedTransactions.length === 0" class="py-8 text-center text-sm text-muted-foreground">
          {{ activeTab === 'table' ? 'Tidak ada Open Bill meja aktif.' : 'Tidak ada Hold Bill counter pada cabang ini.' }}
        </div>
        <div v-else class="space-y-2.5">
          <div
            v-for="tx in displayedTransactions"
            :key="tx.id"
            class="border border-border/80 rounded-xl p-3.5 flex items-center justify-between gap-3 bg-muted/20 hover:bg-muted/35 transition-colors"
          >
            <div class="space-y-1 min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="font-semibold text-sm truncate">{{ tx.hold_label || tx.transaction_number }}</p>
                <Badge
                  v-if="tx.dining_table"
                  variant="outline"
                  class="h-4 px-1.5 text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 shrink-0"
                >
                  Meja {{ tx.dining_table.code }}
                </Badge>
                <Badge v-if="tx.items_count || tx.items?.length" variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums shrink-0">
                  {{ tx.items_count ?? tx.items?.length }} item
                </Badge>
              </div>
              <p class="text-[11px] text-muted-foreground truncate">
                <span class="tabular-nums">{{ tx.transaction_number }}</span>
                <span> · {{ formatDateTime(tx.created_at) }}</span>
                <span v-if="tx.customer?.name"> · {{ tx.customer.name }}</span>
              </p>
              <p class="font-bold text-sm text-primary tabular-nums">{{ formatRupiah(tx.grand_total) }}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Button size="sm" class="h-8" @click="emit('resume-held', tx)">
                <PlayCircle class="w-3.5 h-3.5 mr-1.5" />
                Lanjutkan
              </Button>
              <Button
                size="icon"
                variant="ghost"
                class="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                title="Hapus bill tertahan"
                @click="emit('request-delete-held', tx)"
              >
                <Trash2 class="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>

  <!-- Keyboard Shortcuts Cheat Sheet Dialog -->
  <Dialog :open="shortcutOpen" @update:open="emit('update:shortcutOpen', $event)">
    <DialogContent class="sm:max-w-md p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-5 pb-4 border-b bg-muted/20 space-y-1">
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <Keyboard class="w-4 h-4 text-primary" />
          Pintasan Keyboard Kasir
        </DialogTitle>
        <DialogDescription class="text-xs">
          Gunakan tombol pintas berikut untuk mempercepat transaksi di kasir.
        </DialogDescription>
      </DialogHeader>
      <div class="px-5 py-2 divide-y text-sm">
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Buka / tutup panduan shortcut</span>
          <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">F1</kbd>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Fokus pencarian / scan barcode</span>
          <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">F2</kbd>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Buka dialog pembayaran</span>
          <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">F4</kbd>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Tahan transaksi (Hold Bill)</span>
          <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">F8</kbd>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Lihat daftar Bill Tertahan</span>
          <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">F9</kbd>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Selesaikan pembayaran (di dialog bayar)</span>
          <div class="flex items-center gap-1">
            <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">Ctrl</kbd>
            <span class="text-xs text-muted-foreground">+</span>
            <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">Enter</kbd>
          </div>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Kunci layar POS (jika PIN aktif)</span>
          <div class="flex items-center gap-1">
            <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">Alt</kbd>
            <span class="text-xs text-muted-foreground">+</span>
            <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">L</kbd>
          </div>
        </div>
        <div class="flex items-center justify-between py-2.5">
          <span class="text-muted-foreground">Tutup dialog / drawer aktif</span>
          <kbd class="rounded border bg-muted px-2 py-0.5 text-xs font-sans font-medium">Esc</kbd>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
