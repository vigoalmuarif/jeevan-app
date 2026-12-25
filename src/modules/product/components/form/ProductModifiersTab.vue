<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { HugeiconsIcon } from "@hugeicons/vue";
import {
  Add01Icon,
  AlertCircleIcon,
  LinkSquare01Icon,
  PencilEdit01Icon,
  RefreshIcon,
  Search01Icon,
  SlidersHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "vue-sonner";
import { normalizeError } from "@/lib/errors";
import type { ModifierGroup } from "@/core/types/product.types";
import { modifierGroupService } from "../../services/modifier-group.service";

const AsyncModifierGroupFormDialog = defineAsyncComponent(
  () => import("../../pages/modifier/ModifierGroupFormDialog.vue"),
);

const props = defineProps<{
  isEdit: boolean;
  productId: number | null;
  modelValue: number[];
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: number[]): void;
  (e: "saved", groups: ModifierGroup[]): void;
  (e: "dirtyChange", dirty: boolean): void;
}>();

const router = useRouter();
const allGroups = ref<ModifierGroup[]>([]);
const loading = ref(true);
const loadError = ref("");
const saving = ref(false);
const search = ref("");
const localSelected = ref<number[]>([...props.modelValue]);

// Inline Dialog state (Zero Context Switching — form never loses user input)
const dialogOpen = ref(false);
const editingGroup = ref<ModifierGroup | null>(null);

watch(
  () => props.modelValue,
  (val) => {
    localSelected.value = [...val];
  },
);

const filteredGroups = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return allGroups.value;
  return allGroups.value.filter(
    (g) =>
      g.name.toLowerCase().includes(q) ||
      (g.options ?? []).some((o) => o.name.toLowerCase().includes(q)),
  );
});

const hasUnsavedChanges = computed(() => {
  const a = [...localSelected.value].sort((x, y) => x - y).join(",");
  const b = [...props.modelValue].sort((x, y) => x - y).join(",");
  return a !== b;
});

watch(
  hasUnsavedChanges,
  (dirty) => {
    emit("dirtyChange", dirty);
  },
  { immediate: true },
);

function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function toggleGroup(groupId: number) {
  const next = localSelected.value.includes(groupId)
    ? localSelected.value.filter((id) => id !== groupId)
    : [...localSelected.value, groupId];
  localSelected.value = next;
  if (!props.isEdit) {
    emit("update:modelValue", next);
  }
}

function openCreateDialog() {
  editingGroup.value = null;
  dialogOpen.value = true;
}

function openEditDialog(group: ModifierGroup) {
  editingGroup.value = group;
  dialogOpen.value = true;
}

function openFullManagerInNewTab() {
  const resolved = router.resolve({ name: "products.modifiers.index" });
  window.open(resolved.href, "_blank", "noopener,noreferrer");
}

function handleGroupSaved(savedGroup: ModifierGroup) {
  const idx = allGroups.value.findIndex((g) => g.id === savedGroup.id);
  if (idx >= 0) {
    allGroups.value.splice(idx, 1, savedGroup);
  } else {
    allGroups.value = [savedGroup, ...allGroups.value];
    // Auto-select newly created modifier group for instant workflow
    if (!localSelected.value.includes(savedGroup.id)) {
      const next = [...localSelected.value, savedGroup.id];
      localSelected.value = next;
      if (!props.isEdit) {
        emit("update:modelValue", next);
      }
    }
  }
}

async function saveProductModifiers() {
  if (!props.isEdit || !props.productId) return;
  saving.value = true;
  try {
    const res = await modifierGroupService.syncProductGroups(
      props.productId,
      localSelected.value,
    );
    emit("update:modelValue", [...localSelected.value]);
    emit("saved", res.data);
    toast.success(res.message || "Modifier produk berhasil disimpan.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    saving.value = false;
  }
}

async function fetchGroups() {
  loading.value = true;
  loadError.value = "";
  try {
    const res = await modifierGroupService.list({
      is_active: true,
      per_page: 100,
    });
    allGroups.value = res.data;
  } catch (error) {
    loadError.value = normalizeError(error).message;
    toast.error(loadError.value);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void fetchGroups();
});
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-border/75 bg-card shadow-2xs">
    <!-- Header -->
    <div class="flex flex-col gap-4 border-b border-border/70 p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="flex items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
            <HugeiconsIcon :icon="SlidersHorizontalIcon" class="size-4 shrink-0 text-primary" aria-hidden="true" />
            Pilihan &amp; Topping Produk
            <Badge
              v-if="localSelected.length > 0"
              variant="secondary"
              class="h-5 px-2 text-[11px] font-medium tabular-nums"
            >
              {{ localSelected.length }} dipilih
            </Badge>
          </h2>
          <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
            Pilih atau buat grup pilihan tambahan (seperti Level Gula, Level Es, atau Extra Topping) yang muncul saat kasir melayani pesanan.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="h-8 gap-1.5 text-xs text-muted-foreground"
            title="Buka halaman daftar pilihan di tab baru"
            @click="openFullManagerInNewTab"
          >
            Kelola Semua
            <HugeiconsIcon :icon="LinkSquare01Icon" data-icon="inline-end" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8 gap-1.5 text-xs"
            @click="openCreateDialog"
          >
            <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
            Buat Pilihan Baru
          </Button>
          <Button
            v-if="isEdit"
            type="button"
            size="sm"
            class="h-8 text-xs"
            :disabled="saving || !hasUnsavedChanges"
            @click="saveProductModifiers"
          >
            <Spinner v-if="saving" class="mr-1.5 size-3.5" />
            {{ saving ? "Menyimpan…" : "Simpan Pilihan" }}
          </Button>
        </div>
      </div>

      <!-- Search -->
      <div class="relative sm:max-w-sm">
        <HugeiconsIcon :icon="Search01Icon" class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          v-model="search"
          placeholder="Cari nama grup atau pilihan tambahan..."
          class="bg-background pl-9"
        />
      </div>
    </div>

    <!-- Content -->
    <div class="p-5 sm:p-6">
      <div v-if="loading" class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Skeleton v-for="n in 4" :key="n" class="h-24 rounded-xl" />
      </div>

      <div
        v-else-if="loadError"
        class="flex flex-col items-center justify-center rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-12 text-center"
      >
        <div class="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <HugeiconsIcon :icon="AlertCircleIcon" class="size-5" aria-hidden="true" />
        </div>
        <p class="mt-3 text-sm font-medium text-foreground">
          Gagal memuat grup modifier
        </p>
        <p class="mt-1 max-w-sm text-xs text-muted-foreground">
          {{ loadError }}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="mt-4 h-8 gap-1.5 text-xs"
          @click="fetchGroups"
        >
          <HugeiconsIcon :icon="RefreshIcon" data-icon="inline-start" aria-hidden="true" />
          Coba Lagi
        </Button>
      </div>

      <div
        v-else-if="filteredGroups.length === 0"
        class="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 py-12 text-center"
      >
        <div class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <HugeiconsIcon :icon="SlidersHorizontalIcon" class="size-5" aria-hidden="true" />
        </div>
        <p class="mt-3 text-sm font-medium text-foreground">
          {{ search.trim() ? "Pilihan tidak ditemukan" : "Belum ada pilihan tambahan" }}
        </p>
        <p class="mt-1 max-w-sm text-xs text-muted-foreground">
          Buat grup pilihan baru langsung di sini (contoh: Level Gula, Level Es, atau Extra Topping).
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="mt-4 h-8 gap-1.5 text-xs"
          @click="openCreateDialog"
        >
          <HugeiconsIcon :icon="Add01Icon" data-icon="inline-start" aria-hidden="true" />
          Buat Pilihan Pertama
        </Button>
      </div>

      <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          v-for="group in filteredGroups"
          :key="group.id"
          role="button"
          tabindex="0"
          :aria-pressed="localSelected.includes(group.id)"
          class="group flex cursor-pointer flex-col gap-2.5 rounded-xl border p-4 text-left transition-all"
          :class="
            localSelected.includes(group.id)
              ? 'border-primary/70 bg-primary/[0.06] ring-1 ring-primary/20 shadow-2xs dark:bg-primary/15'
              : 'border-border/80 bg-muted/35 hover:border-border hover:bg-muted/60'
          "
          @click="toggleGroup(group.id)"
          @keydown.enter.prevent="toggleGroup(group.id)"
          @keydown.space.prevent="toggleGroup(group.id)"
        >
          <div class="flex w-full items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-foreground">
                {{ group.name }}
              </p>
              <div class="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge
                  :variant="group.is_required ? 'default' : 'outline'"
                  class="h-4.5 px-1.5 text-[10px]"
                >
                  {{ group.is_required ? "Wajib" : "Opsional" }}
                </Badge>
                <Badge variant="secondary" class="h-4.5 px-1.5 text-[10px]">
                  {{ group.selection_type === "single" ? "Pilih 1" : "Pilih Banyak" }}
                </Badge>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                class="flex size-7 items-center justify-center rounded-lg text-muted-foreground opacity-70 transition hover:bg-muted hover:text-foreground group-hover:opacity-100"
                title="Ubah grup modifier"
                @click.stop="openEditDialog(group)"
              >
                <HugeiconsIcon :icon="PencilEdit01Icon" class="size-3.5" aria-hidden="true" />
              </button>
              <span
                class="flex size-5 items-center justify-center rounded-md border transition-colors"
                :class="
                  localSelected.includes(group.id)
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-muted-foreground/40 bg-card'
                "
              >
                <HugeiconsIcon
                  v-if="localSelected.includes(group.id)"
                  :icon="Tick02Icon"
                  class="size-3.5"
                  aria-hidden="true"
                />
              </span>
            </div>
          </div>

          <div class="flex flex-wrap gap-1 pt-0.5">
            <span
              v-for="opt in (group.options || []).slice(0, 6)"
              :key="opt.id"
              class="inline-flex items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              <span class="font-medium text-foreground">{{ opt.name }}</span>
              <span v-if="opt.price_adjustment > 0" class="tabular-nums">
                +{{ formatRupiah(opt.price_adjustment) }}
              </span>
            </span>
            <span
              v-if="(group.options?.length ?? 0) > 6"
              class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              +{{ (group.options?.length ?? 0) - 6 }} lainnya
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- INLINE CREATE/EDIT MODIFIER GROUP DIALOG (Zero Context Switching) -->
    <AsyncModifierGroupFormDialog
      v-if="dialogOpen"
      v-model:open="dialogOpen"
      :editing-group="editingGroup"
      @saved="handleGroupSaved"
    />
  </section>
</template>
