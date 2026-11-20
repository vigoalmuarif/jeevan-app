<script setup lang="ts">
import { ref } from "vue";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Mail,
  MapPin,
  Phone,
  Trash2,
  Truck,
  User,
} from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";
import type { ComboboxFetcher } from "@/core/composables/useComboBox";
import { supplierService } from "@/modules/partner/services/supplier.service";

export interface SelectedSupplierItem {
  id: number;
  code?: string;
  name: string;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

const props = defineProps<{
  productType: "product" | "service";
  supplierIds: number[];
  selectedSuppliers: SelectedSupplierItem[];
  errorMessage?: string;
}>();

const emit = defineEmits<{
  add: [supplier: SelectedSupplierItem];
  remove: [supplierId: number];
  prev: [];
  next: [];
}>();

const supplierPickerValue = ref<number | null>(null);

const supplierFetcher: ComboboxFetcher = async (search, params, options) =>
  (await supplierService.search(search, params, options)) as unknown as Record<
    string,
    unknown
  >[];

function handleSelect(option: Record<string, unknown> | null) {
  if (!option) return;
  const id = Number(option.id);
  if (!Number.isFinite(id)) return;
  emit("add", {
    id,
    code: typeof option.code === "string" ? option.code : undefined,
    name: String(option.name ?? ""),
    contact_person:
      typeof option.contact_person === "string" ? option.contact_person : null,
    phone: typeof option.phone === "string" ? option.phone : null,
    email: typeof option.email === "string" ? option.email : null,
    address: typeof option.address === "string" ? option.address : null,
  });
  supplierPickerValue.value = null;
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="productType === 'service'"
      class="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-amber-800 dark:text-amber-300"
    >
      <div class="flex items-start gap-3">
        <AlertCircle
          class="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400"
        />
        <div class="space-y-1">
          <h4 class="font-semibold text-foreground">
            Produk Jasa Tidak Menggunakan Pemasok
          </h4>
          <p class="text-xs text-muted-foreground">
            Relasi pemasok hanya berlaku untuk produk fisik yang dibeli melalui
            Purchase Order atau penerimaan barang.
          </p>
        </div>
      </div>
    </div>

    <section v-else class="space-y-5 rounded-xl border bg-card p-5 shadow-sm">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="flex items-center gap-2 font-semibold">
            <Truck class="size-4 text-primary" />
            Pemasok Produk
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">
            Satu produk dapat dihubungkan dengan beberapa pemasok. Produk tanpa
            pemasok tetap tersedia untuk semua pemasok pada PO dan penerimaan
            barang.
          </p>
        </div>
        <Badge variant="secondary" class="shrink-0">
          {{ selectedSuppliers.length }} pemasok terhubung
        </Badge>
      </div>

      <Field :data-invalid="!!errorMessage" class="max-w-xl">
        <FieldLabel>Tambah Pemasok</FieldLabel>
        <ServerComboBox
          v-model="supplierPickerValue"
          :fetcher="supplierFetcher"
          :params="{ filter: { is_active: 1 } }"
          :exclude-values="supplierIds"
          placeholder="Cari & pilih pemasok untuk ditambahkan..."
          search-placeholder="Ketik nama, kode, atau telepon pemasok..."
          empty-text="Pemasok tidak ditemukan."
          :aria-invalid="!!errorMessage"
          @select="handleSelect"
        >
          <template #option="{ option }">
            <div class="flex flex-col py-0.5">
              <div class="flex items-center gap-2">
                <span class="font-medium">{{ option.name }}</span>
                <span
                  v-if="option.code"
                  class="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                >
                  {{ option.code }}
                </span>
              </div>
              <span
                v-if="option.contact_person || option.phone"
                class="text-xs text-muted-foreground"
              >
                {{
                  [option.contact_person, option.phone]
                    .filter(Boolean)
                    .join(" · ")
                }}
              </span>
            </div>
          </template>
        </ServerComboBox>
        <FieldError>{{ errorMessage }}</FieldError>
      </Field>

      <div
        v-if="selectedSuppliers.length === 0"
        class="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-6 py-10 text-center"
      >
        <div
          class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground"
        >
          <Truck class="size-5" />
        </div>
        <p class="mt-3 text-sm font-medium text-foreground">
          Belum ada pemasok terhubung
        </p>
        <p class="mt-1 max-w-md text-xs text-muted-foreground">
          Gunakan kolom pencarian di atas untuk menghubungkan satu atau lebih
          pemasok ke produk ini.
        </p>
      </div>

      <div v-else class="grid gap-3 sm:grid-cols-2">
        <div
          v-for="supplier in selectedSuppliers"
          :key="supplier.id"
          class="flex items-start justify-between gap-3 rounded-xl border bg-background p-4 transition-colors hover:border-border/80"
        >
          <div class="min-w-0 space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-semibold text-foreground">
                {{ supplier.name }}
              </span>
              <Badge
                v-if="supplier.code"
                variant="outline"
                class="font-mono text-[10px]"
              >
                {{ supplier.code }}
              </Badge>
            </div>
            <div class="space-y-1 text-xs text-muted-foreground">
              <div v-if="supplier.contact_person" class="flex items-center gap-1.5">
                <User class="size-3.5 shrink-0 opacity-70" />
                <span class="truncate">{{ supplier.contact_person }}</span>
              </div>
              <div v-if="supplier.phone" class="flex items-center gap-1.5">
                <Phone class="size-3.5 shrink-0 opacity-70" />
                <span class="truncate">{{ supplier.phone }}</span>
              </div>
              <div v-if="supplier.email" class="flex items-center gap-1.5">
                <Mail class="size-3.5 shrink-0 opacity-70" />
                <span class="truncate">{{ supplier.email }}</span>
              </div>
              <div v-if="supplier.address" class="flex items-start gap-1.5">
                <MapPin class="mt-0.5 size-3.5 shrink-0 opacity-70" />
                <span class="line-clamp-2">{{ supplier.address }}</span>
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="size-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            :aria-label="`Hapus pemasok ${supplier.name}`"
            @click="emit('remove', supplier.id)"
          >
            <Trash2 class="size-4" />
          </Button>
        </div>
      </div>
    </section>

    <div class="flex items-center justify-between pt-2">
      <Button type="button" variant="outline" @click="emit('prev')">
        <ArrowLeft class="mr-2 size-4" /> Kembali ke Informasi Umum
      </Button>
      <Button type="button" variant="outline" @click="emit('next')">
        Lanjut ke Varian & Satuan <ArrowRight class="ml-2 size-4" />
      </Button>
    </div>
  </div>
</template>
