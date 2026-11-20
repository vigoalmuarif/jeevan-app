<script setup lang="ts">
import { ref, watch } from "vue";
import { ArrowLeft, ArrowRight, CircleDollarSign, Tag } from "@lucide/vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MoneyInput from "@/components/ui/input-group/MoneyInput.vue";
import { Switch } from "@/components/ui/switch";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { useCan } from "@/core/composables/useCan";
import type { BranchCombobox } from "@/core/types/branch.types";
import type { ProductVariant } from "@/core/types/product.types";
import type { PriceListItem } from "../../composables/useProductFormLookups";
import { productService } from "../../services/product.service";

export interface PricingFormState {
  type: "product" | "service";
  is_taxable: boolean;
  tax_rate: number | "";
}

const props = defineProps<{
  form: PricingFormState;
  isEdit: boolean;
  productId: number | null;
  activeVariants: ProductVariant[];
  branches: BranchCombobox[];
  priceLists: PriceListItem[];
  loadingPricing: boolean;
  errors: Record<string, string>;
}>();

const emit = defineEmits<{
  refreshProduct: [];
  priceListCreated: [item: PriceListItem];
  prev: [];
  next: [];
}>();

const { can } = useCan();

const priceTierDialogOpen = ref(false);
const priceListForTier = ref<number | "">("");
const tierQuantity = ref<number | "">(2);
const tierPrice = ref<number | "">("");
const tierMode = ref<"fixed" | "margin" | "follow_center">("fixed");
const tierBranch = ref<number | "">("");
const priceListName = ref("");
const priceBusy = ref(false);
const priceListBusy = ref(false);

function messageFor(key: string) {
  return props.errors[key] ?? "";
}

async function removePriceTier(variantUnitId: number, priceId: number) {
  if (!window.confirm("Hapus aturan harga bertingkat ini?")) return;
  priceBusy.value = true;
  try {
    await productService.deleteUnitPrice(variantUnitId, priceId);
    emit("refreshProduct");
    toast.success("Aturan harga berhasil dihapus.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    priceBusy.value = false;
  }
}

async function addPriceTier(variantUnitId: number) {
  if (
    tierPrice.value === "" ||
    Number(tierPrice.value) < 0 ||
    Number(tierQuantity.value) <= 1
  ) {
    toast.error("Isi harga dan kuantitas minimum di atas 1.");
    return;
  }
  priceBusy.value = true;
  try {
    await productService.createUnitPrice(variantUnitId, {
      price_list_id:
        priceListForTier.value === "" ? null : Number(priceListForTier.value),
      branch_id: tierBranch.value === "" ? null : Number(tierBranch.value),
      min_qty: Number(tierQuantity.value),
      price: Number(tierPrice.value),
      pricing_mode: tierMode.value,
    });
    toast.success("Harga bertingkat berhasil ditambahkan.");
    tierQuantity.value = 2;
    tierPrice.value = "";
    emit("refreshProduct");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    priceBusy.value = false;
  }
}

async function createPriceList() {
  if (!priceListName.value.trim()) {
    toast.error("Nama daftar harga wajib diisi.");
    return;
  }
  priceListBusy.value = true;
  try {
    const created = await productService.createPriceList({
      name: priceListName.value.trim(),
      is_default: props.priceLists.length === 0,
    });
    emit("priceListCreated", created);
    priceListForTier.value = created.id;
    priceListName.value = "";
    toast.success("Daftar harga berhasil dibuat.");
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    priceListBusy.value = false;
  }
}

watch(
  () => props.productId,
  () => {
    tierQuantity.value = 2;
    tierPrice.value = "";
    priceListForTier.value = "";
    tierBranch.value = "";
  },
);
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
      <div>
        <h2 class="flex items-center gap-2 font-semibold">
          <CircleDollarSign class="size-4 text-primary" />Pajak transaksi
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">
          Tentukan apakah produk dikenakan pajak (PPN) saat penjualan.
        </p>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex items-center gap-3">
          <Switch id="taxable" v-model="form.is_taxable" />
          <FieldLabel for="taxable" class="font-medium">
            Produk dikenakan pajak (PPN)
          </FieldLabel>
        </div>
        <Field
          v-if="form.is_taxable"
          :data-invalid="!!messageFor('tax_rate')"
        >
          <FieldLabel for="tax-rate">Tarif pajak (%)</FieldLabel>
          <Input
            id="tax-rate"
            v-model.number="form.tax_rate"
            type="number"
            min="0"
            max="100"
            step="0.01"
            required
            placeholder="11"
          />
          <FieldError>{{ messageFor("tax_rate") }}</FieldError>
        </Field>
      </div>
    </section>

    <div
      v-if="!isEdit"
      class="rounded-xl border border-muted bg-muted/20 p-5 text-sm text-muted-foreground"
    >
      <div class="flex items-start gap-3">
        <CircleDollarSign class="mt-0.5 size-5 shrink-0 text-primary" />
        <div class="space-y-1">
          <h4 class="font-semibold text-foreground">
            Harga Bertingkat (Grosir / Price List)
          </h4>
          <p class="text-xs">
            Harga bertingkat berdasarkan kuantitas pembelian atau price list
            khusus cabang dapat dikonfigurasi setelah produk pertama kali
            disimpan.
          </p>
        </div>
      </div>
    </div>

    <template v-else>
      <div
        v-if="loadingPricing"
        class="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
      >
        <Spinner class="size-3.5" /> Memuat daftar harga & cabang…
      </div>

      <section
        v-if="isEdit && activeVariants.length && form.type === 'product'"
        class="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
      >
        <div class="space-y-1">
          <h3 class="flex items-center gap-2 font-medium">
            <CircleDollarSign class="size-4 text-primary" />Harga bertingkat
          </h3>
          <p class="text-sm text-muted-foreground">
            Lihat dan kelola harga grosir berdasarkan kuantitas, daftar harga,
            atau cabang.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          @click="priceTierDialogOpen = true"
        >
          Kelola harga bertingkat
        </Button>
      </section>

      <Dialog v-model:open="priceTierDialogOpen">
        <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle class="flex items-center gap-2">
              <CircleDollarSign class="size-4 text-primary" />Harga bertingkat
            </DialogTitle>
            <DialogDescription>
              Atur harga grosir berdasarkan kuantitas minimum, daftar harga,
              atau cabang.
            </DialogDescription>
          </DialogHeader>

          <div class="grid gap-3 sm:grid-cols-3">
            <Field>
              <FieldLabel>Daftar harga (opsional)</FieldLabel>
              <ComboboxSelect
                v-model="priceListForTier"
                :options="[
                  { value: '', label: 'Harga umum' },
                  ...priceLists.map((list) => ({
                    value: list.id,
                    label: `${list.name}${list.is_default ? ' (default)' : ''}`,
                  })),
                ]"
                placeholder="Pilih daftar harga"
                search-placeholder="Cari daftar harga..."
              />
            </Field>
            <Field>
              <FieldLabel>Cabang khusus (opsional)</FieldLabel>
              <ComboboxSelect
                v-model="tierBranch"
                :options="[
                  { value: '', label: 'Semua cabang' },
                  ...branches.map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  })),
                ]"
                placeholder="Semua cabang"
                search-placeholder="Cari cabang..."
              />
            </Field>
            <Field>
              <FieldLabel>Mode harga</FieldLabel>
              <ComboboxSelect
                v-model="tierMode"
                :options="[
                  { value: 'fixed', label: 'Harga tetap' },
                  { value: 'margin', label: 'Persentase margin' },
                  { value: 'follow_center', label: 'Ikuti harga pusat' },
                ]"
                placeholder="Pilih mode harga"
              />
            </Field>
            <Field>
              <FieldLabel>Minimum kuantitas</FieldLabel>
              <Input
                v-model.number="tierQuantity"
                type="number"
                min="1.0001"
                step="any"
              />
            </Field>
            <Field>
              <FieldLabel>
                {{ tierMode === "margin" ? "Margin (%)" : "Harga" }}
              </FieldLabel>
              <MoneyInput v-if="tierMode !== 'margin'" v-model="tierPrice" />
              <Input
                v-else
                v-model.number="tierPrice"
                type="number"
                min="0"
                step="0.01"
              />
            </Field>
          </div>

          <div
            v-if="can('product.create')"
            class="flex flex-col gap-2 rounded-md bg-muted/40 p-3 sm:flex-row sm:items-end"
          >
            <Field class="flex-1">
              <FieldLabel>Daftar harga baru (opsional)</FieldLabel>
              <Input
                v-model="priceListName"
                placeholder="Contoh: Harga Grosir"
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              :disabled="priceListBusy"
              @click="createPriceList"
            >
              <Spinner v-if="priceListBusy" />Buat daftar harga
            </Button>
          </div>

          <div
            v-for="variant in activeVariants"
            :key="variant.id"
            class="space-y-2 rounded-md bg-muted/30 p-3"
          >
            <h4 class="flex items-center gap-2 text-sm font-medium">
              <Tag class="size-4 text-primary" />
              {{ variant.sku
              }}<span v-if="variant.name"> · {{ variant.name }}</span>
            </h4>
            <div
              v-for="variantUnit in variant.units"
              :key="variantUnit.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2 text-sm"
            >
              <div class="space-y-1">
                <span class="font-medium">
                  {{ variantUnit.unit.name }} ({{ variantUnit.unit.code }})
                </span>
                <div
                  v-if="variantUnit.prices?.length"
                  class="flex flex-wrap gap-2 text-muted-foreground"
                >
                  <span
                    v-for="price in variantUnit.prices"
                    :key="price.id"
                    class="inline-flex items-center gap-1 rounded bg-muted px-2 py-1"
                  >
                    min. {{ price.min_qty }}:
                    {{
                      new Intl.NumberFormat("id-ID", {
                        style: "currency",
                        currency: "IDR",
                        maximumFractionDigits: 0,
                      }).format(Number(price.price))
                    }}
                    <Button
                      v-if="can('product.delete')"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-5 px-1 text-destructive"
                      :disabled="priceBusy"
                      :aria-label="`Hapus harga tier ${price.id}`"
                      @click="removePriceTier(variantUnit.id, price.id)"
                    >
                      ×
                    </Button>
                  </span>
                </div>
                <span v-else class="text-muted-foreground">
                  Belum ada harga bertingkat
                </span>
              </div>
              <Button
                v-if="can('product.create')"
                type="button"
                size="sm"
                variant="outline"
                :disabled="priceBusy"
                @click="addPriceTier(variantUnit.id)"
              >
                <Spinner v-if="priceBusy" />Tambah tier
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              @click="priceTierDialogOpen = false"
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </template>

    <div class="flex justify-between pt-2">
      <Button type="button" variant="outline" @click="emit('prev')">
        <ArrowLeft class="mr-2 size-4" /> Cabang
      </Button>
      <Button type="button" variant="outline" @click="emit('next')">
        Lanjut ke Gambar <ArrowRight class="ml-2 size-4" />
      </Button>
    </div>
  </div>
</template>
