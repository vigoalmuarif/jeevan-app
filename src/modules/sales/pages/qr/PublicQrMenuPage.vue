<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import Spinner from '@/components/ui/spinner/Spinner.vue'
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  XCircle,
} from '@lucide/vue'
import { qrOrderService } from '../../services/qr-order.service'
import type {
  PublicQrMenuItem,
  PublicQrMenuResponse,
  PublicQrModifierOption,
  PublicQrOrderStatus,
} from '../../types/qr-order.types'
import { extractApiError, formatRupiah } from '../../utils/format'

interface CartEntry {
  key: string
  item: PublicQrMenuItem
  quantity: number
  notes: string
  modifiers: Array<{ option: PublicQrModifierOption; quantity: number }>
}

const route = useRoute()
const token = computed(() => String(route.params.token ?? ''))

const loading = ref(true)
const errorMessage = ref<string | null>(null)
const menuData = ref<PublicQrMenuResponse | null>(null)
const activeCategoryId = ref<number | 'all'>('all')
const searchQuery = ref('')

// Cart state
const cart = ref<CartEntry[]>([])
const showCartDialog = ref(false)
const guestName = ref('')
const guestPhone = ref('')
const guestCount = ref(1)
const orderNotes = ref('')
const submittingOrder = ref(false)

// Modifier dialog state
const modifierDialogOpen = ref(false)
const modifierTargetItem = ref<PublicQrMenuItem | null>(null)
const selectedModifierIds = ref<Record<number, number[]>>({})
const itemNoteDraft = ref('')

// Active order tracker
const trackedOrder = ref<PublicQrOrderStatus | null>(null)
let pollTimer: ReturnType<typeof setInterval> | null = null

const filteredItems = computed(() => {
  const list = menuData.value?.items ?? []
  const q = searchQuery.value.trim().toLowerCase()

  return list.filter((item) => {
    if (activeCategoryId.value !== 'all' && item.category_id !== activeCategoryId.value) {
      return false
    }
    if (q && !item.name.toLowerCase().includes(q) && !(item.variant_name ?? '').toLowerCase().includes(q)) {
      return false
    }
    return true
  })
})

const totalCartQty = computed(() => cart.value.reduce((sum, entry) => sum + entry.quantity, 0))

function entryUnitPrice(entry: CartEntry): number {
  const modExtra = entry.modifiers.reduce((sum, m) => sum + m.option.price_adjustment * m.quantity, 0)
  return entry.item.price + modExtra
}

const totalCartAmount = computed(() =>
  cart.value.reduce((sum, entry) => sum + entryUnitPrice(entry) * entry.quantity, 0),
)

const kitchenStatusLabel = computed(() => {
  switch (trackedOrder.value?.kitchen_status) {
    case 'waiting_approval':
      return 'Menunggu Konfirmasi Kasir'
    case 'confirmed':
    case 'pending':
      return 'Diterima — Antri di Dapur'
    case 'preparing':
      return 'Sedang Dimasak'
    case 'ready':
      return 'Siap Disajikan!'
    case 'served':
      return 'Sudah Disajikan'
    case 'rejected':
      return 'Pesanan Ditolak'
    default:
      return trackedOrder.value?.status_label ?? '-'
  }
})

async function loadMenu() {
  loading.value = true
  errorMessage.value = null
  try {
    menuData.value = await qrOrderService.getPublicMenu(token.value)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'QR Meja tidak valid atau sedang tidak aktif.')
  } finally {
    loading.value = false
  }
}

function handleAddItemClick(item: PublicQrMenuItem) {
  if (item.is_sold_out) return
  if (item.modifier_groups && item.modifier_groups.length > 0) {
    modifierTargetItem.value = item
    const init: Record<number, number[]> = {}
    for (const grp of item.modifier_groups) {
      init[grp.id] = []
    }
    selectedModifierIds.value = init
    itemNoteDraft.value = ''
    modifierDialogOpen.value = true
    return
  }

  addToCart(item, [], '')
}

function toggleModifierOption(groupId: number, optionId: number, selectionType: 'single' | 'multiple', maxSelect: number | null) {
  const current = selectedModifierIds.value[groupId] ?? []
  if (selectionType === 'single') {
    selectedModifierIds.value[groupId] = current.includes(optionId) ? [] : [optionId]
    return
  }

  if (current.includes(optionId)) {
    selectedModifierIds.value[groupId] = current.filter((id) => id !== optionId)
    return
  }

  if (maxSelect && current.length >= maxSelect) {
    toast.warning(`Maksimal pilih ${maxSelect} opsi.`)
    return
  }
  selectedModifierIds.value[groupId] = [...current, optionId]
}

function confirmAddWithModifiers() {
  const item = modifierTargetItem.value
  if (!item) return

  const chosen: Array<{ option: PublicQrModifierOption; quantity: number }> = []
  for (const grp of item.modifier_groups) {
    const ids = selectedModifierIds.value[grp.id] ?? []
    if (grp.is_required && ids.length < Math.max(1, grp.min_select)) {
      toast.warning(`Pilihan '${grp.name}' wajib dipilih minimal ${Math.max(1, grp.min_select)}.`)
      return
    }
    for (const id of ids) {
      const opt = grp.options.find((o) => o.id === id)
      if (opt) chosen.push({ option: opt, quantity: 1 })
    }
  }

  addToCart(item, chosen, itemNoteDraft.value.trim())
  modifierDialogOpen.value = false
}

function addToCart(
  item: PublicQrMenuItem,
  modifiers: Array<{ option: PublicQrModifierOption; quantity: number }>,
  notes: string,
) {
  const modKey = modifiers.map((m) => m.option.id).sort((a, b) => a - b).join(',')
  const key = `${item.product_variant_unit_id}|${modKey}|${notes}`

  const existing = cart.value.find((e) => e.key === key)
  if (existing) {
    existing.quantity += 1
  } else {
    cart.value.push({ key, item, quantity: 1, notes, modifiers })
  }
  toast.success(`${item.name} ditambahkan`)
}

function updateCartQty(entry: CartEntry, delta: number) {
  entry.quantity += delta
  if (entry.quantity <= 0) {
    cart.value = cart.value.filter((e) => e.key !== entry.key)
  }
}

async function handleSubmitOrder() {
  if (cart.value.length === 0) return

  submittingOrder.value = true
  try {
    const res = await qrOrderService.submitPublicOrder(token.value, {
      guest_name: guestName.value.trim() || null,
      guest_phone: guestPhone.value.trim() || null,
      guest_count: Math.max(1, Number(guestCount.value) || 1),
      notes: orderNotes.value.trim() || null,
      items: cart.value.map((entry) => ({
        product_variant_unit_id: entry.item.product_variant_unit_id,
        quantity: entry.quantity,
        notes: entry.notes || null,
        modifiers: entry.modifiers.map((m) => ({
          modifier_option_id: m.option.id,
          quantity: m.quantity,
        })),
      })),
    })

    trackedOrder.value = res.data
    cart.value = []
    orderNotes.value = ''
    showCartDialog.value = false
    toast.success(res.message)
    startPollingOrderStatus(res.data.order_code)
  } catch (err) {
    toast.error(extractApiError(err, 'Gagal mengirim pesanan.'))
  } finally {
    submittingOrder.value = false
  }
}

function startPollingOrderStatus(orderCode: string) {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = setInterval(async () => {
    try {
      const updated = await qrOrderService.getPublicOrderStatus(token.value, orderCode)
      trackedOrder.value = updated
      if (updated.status === 'rejected' || updated.kitchen_status === 'served') {
        if (pollTimer) clearInterval(pollTimer)
      }
    } catch {
      // ignore transient network errors
    }
  }, 10000)
}

function startNewOrder() {
  if (pollTimer) clearInterval(pollTimer)
  trackedOrder.value = null
}

onMounted(() => {
  void loadMenu()
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<template>
  <div class="min-h-screen bg-muted/30 pb-28">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div class="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5">
        <div class="flex items-center gap-3 min-w-0">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UtensilsCrossed class="size-5" />
          </div>
          <div class="min-w-0">
            <h1 class="truncate text-base font-semibold tracking-tight text-foreground">
              {{ menuData?.merchant.name ?? 'Menu Digital' }}
            </h1>
            <p class="truncate text-xs text-muted-foreground">
              {{ menuData?.branch.name ?? 'Memuat outlet...' }}
            </p>
          </div>
        </div>

        <Badge
          v-if="menuData"
          variant="outline"
          class="shrink-0 border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
        >
          Meja {{ menuData.table.code }}
        </Badge>
      </div>
    </header>

    <main class="mx-auto max-w-2xl px-4 py-4">
      <!-- Error State -->
      <div
        v-if="errorMessage"
        class="mt-10 flex flex-col items-center rounded-2xl border bg-card p-8 text-center"
      >
        <XCircle class="size-12 text-rose-500 mb-3" />
        <h2 class="text-base font-semibold text-foreground">Menu Tidak Tersedia</h2>
        <p class="mt-1 text-sm text-muted-foreground max-w-sm">{{ errorMessage }}</p>
      </div>

      <!-- Loading State -->
      <div v-else-if="loading" class="space-y-3">
        <Skeleton class="h-10 w-full rounded-xl" />
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton v-for="n in 6" :key="n" class="h-28 rounded-2xl" />
        </div>
      </div>

      <!-- Order Status Tracker View -->
      <section v-else-if="trackedOrder" class="space-y-4">
        <div class="rounded-2xl border bg-card p-5 text-center space-y-3">
          <div
            class="mx-auto flex size-14 items-center justify-center rounded-2xl"
            :class="trackedOrder.status === 'rejected'
              ? 'bg-rose-500/10 text-rose-600'
              : trackedOrder.kitchen_status === 'ready' || trackedOrder.kitchen_status === 'served'
                ? 'bg-emerald-500/10 text-emerald-600'
                : 'bg-sky-500/10 text-sky-600'"
          >
            <XCircle v-if="trackedOrder.status === 'rejected'" class="size-7" />
            <CheckCircle2 v-else-if="trackedOrder.kitchen_status === 'ready' || trackedOrder.kitchen_status === 'served'" class="size-7" />
            <ChefHat v-else-if="trackedOrder.status === 'approved'" class="size-7" />
            <Clock v-else class="size-7" />
          </div>

          <div>
            <p class="text-xs font-medium text-muted-foreground tabular-nums">
              Kode Pesanan {{ trackedOrder.order_code }}
            </p>
            <h2 class="mt-1 text-lg font-semibold tracking-tight text-foreground">
              {{ kitchenStatusLabel }}
            </h2>
            <p v-if="trackedOrder.rejection_reason" class="mt-1 text-xs text-rose-600">
              Alasan: {{ trackedOrder.rejection_reason }}
            </p>
          </div>
        </div>

        <div class="rounded-2xl border bg-card p-4 space-y-3">
          <h3 class="text-sm font-semibold text-foreground">Rincian Pesanan</h3>
          <div class="divide-y">
            <div
              v-for="(item, idx) in trackedOrder.items"
              :key="idx"
              class="flex items-start justify-between gap-3 py-2.5 text-sm"
            >
              <div class="min-w-0">
                <p class="font-medium text-foreground">
                  {{ item.quantity }}× {{ item.item_name }}
                  <span v-if="item.variant_name" class="text-muted-foreground">({{ item.variant_name }})</span>
                </p>
                <p v-if="item.modifiers.length > 0" class="text-xs text-muted-foreground">
                  + {{ item.modifiers.map((m) => m.name).join(', ') }}
                </p>
                <p v-if="item.notes" class="text-xs italic text-muted-foreground">{{ item.notes }}</p>
              </div>
              <span class="shrink-0 font-semibold tabular-nums text-foreground">
                {{ formatRupiah(item.line_total) }}
              </span>
            </div>
          </div>
          <div class="flex items-center justify-between border-t pt-3 text-sm font-semibold">
            <span>Estimasi Total</span>
            <span class="tabular-nums text-primary">{{ formatRupiah(trackedOrder.estimated_total) }}</span>
          </div>
        </div>

        <Button class="w-full h-11" variant="outline" @click="startNewOrder">
          Pesan Menu Tambahan
        </Button>
      </section>

      <!-- Digital Menu Catalog View -->
      <section v-else-if="menuData" class="space-y-4">
        <!-- Search -->
        <div class="relative">
          <Search class="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            v-model="searchQuery"
            placeholder="Cari menu makanan atau minuman..."
            class="h-10 rounded-xl bg-card pl-9 text-sm"
          />
        </div>

        <!-- Category Pills -->
        <div class="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            class="shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
            :class="activeCategoryId === 'all'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-muted-foreground'"
            @click="activeCategoryId = 'all'"
          >
            Semua Menu
          </button>
          <button
            v-for="cat in menuData.categories"
            :key="cat.id"
            type="button"
            class="shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
            :class="activeCategoryId === cat.id
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-muted-foreground'"
            @click="activeCategoryId = cat.id"
          >
            {{ cat.name }}
          </button>
        </div>

        <!-- Items Grid -->
        <div v-if="filteredItems.length === 0" class="rounded-2xl border border-dashed bg-card py-12 text-center text-sm text-muted-foreground">
          Menu tidak ditemukan.
        </div>

        <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div
            v-for="item in filteredItems"
            :key="item.product_variant_unit_id"
            class="flex items-center justify-between gap-3 rounded-2xl border bg-card p-3.5 transition-all"
            :class="item.is_sold_out ? 'opacity-60' : 'hover:border-primary/40'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <img
                v-if="item.image_url"
                :src="item.image_url"
                :alt="item.name"
                class="size-16 shrink-0 rounded-xl object-cover border"
              />
              <div
                v-else
                class="flex size-16 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground font-semibold text-sm"
              >
                {{ item.name.slice(0, 2).toUpperCase() }}
              </div>

              <div class="min-w-0 space-y-0.5">
                <p class="truncate text-sm font-semibold text-foreground">{{ item.name }}</p>
                <p v-if="item.variant_name" class="truncate text-xs text-muted-foreground">{{ item.variant_name }}</p>
                <p class="text-sm font-bold text-primary tabular-nums">{{ formatRupiah(item.price) }}</p>
                <Badge v-if="item.is_sold_out" variant="destructive" class="text-[10px] h-4 px-1.5">
                  Habis (86)
                </Badge>
              </div>
            </div>

            <Button
              size="sm"
              :disabled="item.is_sold_out"
              class="shrink-0 h-8 rounded-lg px-3 text-xs"
              @click="handleAddItemClick(item)"
            >
              <Plus class="size-3.5 mr-1" />
              Tambah
            </Button>
          </div>
        </div>
      </section>
    </main>

    <!-- Sticky Bottom Cart Bar -->
    <div
      v-if="menuData && !trackedOrder && totalCartQty > 0"
      class="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3.5 backdrop-blur"
    >
      <div class="mx-auto max-w-2xl">
        <Button class="h-12 w-full justify-between rounded-xl px-4 text-sm font-semibold" @click="showCartDialog = true">
          <span class="inline-flex items-center gap-2">
            <ShoppingBag class="size-4" />
            <span>{{ totalCartQty }} item di keranjang</span>
          </span>
          <span class="tabular-nums">{{ formatRupiah(totalCartAmount) }}</span>
        </Button>
      </div>
    </div>

    <!-- Modifier Picker Dialog -->
    <Dialog v-model:open="modifierDialogOpen">
      <DialogContent class="sm:max-w-[440px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader class="px-6 py-4 border-b shrink-0">
          <DialogTitle>{{ modifierTargetItem?.name }}</DialogTitle>
          <DialogDescription>Pilih tambahan / topping sesuai selera.</DialogDescription>
        </DialogHeader>

        <div v-if="modifierTargetItem" class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <div v-for="grp in modifierTargetItem.modifier_groups" :key="grp.id" class="space-y-2">
            <div class="flex items-center justify-between">
              <Label class="text-sm font-semibold">{{ grp.name }}</Label>
              <Badge v-if="grp.is_required" variant="secondary" class="text-[10px]">Wajib</Badge>
            </div>
            <div class="space-y-1.5">
              <button
                v-for="opt in grp.options"
                :key="opt.id"
                type="button"
                class="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors"
                :class="(selectedModifierIds[grp.id] ?? []).includes(opt.id)
                  ? 'border-primary bg-primary/10 text-foreground font-medium'
                  : 'border-border bg-card text-muted-foreground'"
                @click="toggleModifierOption(grp.id, opt.id, grp.selection_type, grp.max_select)"
              >
                <span>{{ opt.name }}</span>
                <span v-if="opt.price_adjustment > 0" class="tabular-nums">+{{ formatRupiah(opt.price_adjustment) }}</span>
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label>Catatan Item (Opsional)</Label>
            <Input v-model="itemNoteDraft" class="w-full" placeholder="Contoh: Tidak pedas, es sedikit..." />
          </div>
        </div>

        <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40">
          <Button variant="outline" @click="modifierDialogOpen = false">Batal</Button>
          <Button @click="confirmAddWithModifiers">Tambahkan ke Keranjang</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Cart & Checkout Dialog -->
    <Dialog v-model:open="showCartDialog">
      <DialogContent class="sm:max-w-[480px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader class="px-6 py-4 border-b shrink-0">
          <DialogTitle>Konfirmasi Pesanan · Meja {{ menuData?.table.code }}</DialogTitle>
          <DialogDescription>
            {{ menuData?.ordering_mode === 'direct_to_kitchen'
              ? 'Pesanan akan langsung dikirim ke dapur.'
              : 'Pesanan akan diverifikasi oleh kasir sebelum dimasak.' }}
          </DialogDescription>
        </DialogHeader>

        <div class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <div class="divide-y rounded-xl border px-3">
            <div v-for="entry in cart" :key="entry.key" class="flex items-center justify-between gap-3 py-3">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-foreground">{{ entry.item.name }}</p>
                <p v-if="entry.modifiers.length > 0" class="text-[11px] text-muted-foreground">
                  + {{ entry.modifiers.map((m) => m.option.name).join(', ') }}
                </p>
                <p class="text-xs font-semibold text-primary tabular-nums">
                  {{ formatRupiah(entryUnitPrice(entry) * entry.quantity) }}
                </p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <Button variant="outline" size="icon" class="size-7" @click="updateCartQty(entry, -1)">
                  <Minus class="size-3.5" />
                </Button>
                <span class="w-6 text-center text-xs font-semibold tabular-nums">{{ entry.quantity }}</span>
                <Button variant="outline" size="icon" class="size-7" @click="updateCartQty(entry, 1)">
                  <Plus class="size-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="min-w-0 space-y-1.5">
              <Label for="qr-guest-name">Nama Anda (Opsional)</Label>
              <Input id="qr-guest-name" v-model="guestName" class="w-full" placeholder="Contoh: Andi" />
            </div>
            <div class="min-w-0 space-y-1.5">
              <Label for="qr-guest-pax">Jumlah Tamu</Label>
              <Input id="qr-guest-pax" v-model.number="guestCount" type="number" min="1" max="50" class="w-full tabular-nums" />
            </div>
          </div>

          <div class="space-y-1.5">
            <Label for="qr-order-notes">Catatan Pesanan (Opsional)</Label>
            <Textarea id="qr-order-notes" v-model="orderNotes" rows="2" class="w-full" placeholder="Alergi, urutan penyajian, dsb." />
          </div>

          <div class="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3 text-sm font-semibold">
            <span>Estimasi Total</span>
            <span class="tabular-nums text-primary">{{ formatRupiah(totalCartAmount) }}</span>
          </div>
        </div>

        <DialogFooter class="mx-0 mb-0 px-6 py-4 border-t shrink-0 bg-muted/40">
          <Button variant="outline" :disabled="submittingOrder" @click="showCartDialog = false">
            Tambah Menu
          </Button>
          <Button :disabled="submittingOrder || cart.length === 0" @click="handleSubmitOrder">
            <Spinner v-if="submittingOrder" class="mr-2 size-4" />
            Kirim Pesanan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
