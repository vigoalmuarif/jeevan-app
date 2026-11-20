<script setup lang="ts">
import { ref, watch } from "vue";
import { AlertCircle, ArrowLeft, ArrowRight, Store } from "@lucide/vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { normalizeError } from "@/lib/errors";
import { useCan } from "@/core/composables/useCan";
import type { BranchCombobox } from "@/core/types/branch.types";
import type { ProductVariant } from "@/core/types/product.types";
import { productService } from "../../services/product.service";

const props = defineProps<{
  isEdit: boolean;
  canBeSold: boolean;
  productId: number | null;
  activeVariants: ProductVariant[];
  branches: BranchCombobox[];
  loadingBranches: boolean;
}>();

const emit = defineEmits<{
  prev: [];
  next: [];
}>();

const { can } = useCan();

const branchForAllocation = ref<number | "">("");
const branchBusy = ref(false);
const branchAvailabilityLoading = ref(false);
const branchAvailability = ref<
  Record<
    number,
    {
      is_available: boolean;
      source: string | null;
      override_type: "include" | "exclude" | null;
    }
  >
>({});

async function loadBranchAvailability() {
  if (branchForAllocation.value === "") {
    branchAvailability.value = {};
    return;
  }
  branchAvailabilityLoading.value = true;
  try {
    const availability = await productService.productAvailabilityAtBranch(
      Number(branchForAllocation.value),
    );
    branchAvailability.value = Object.fromEntries(
      availability.map((item) => [
        item.product_variant_id,
        {
          is_available: item.is_available,
          source: item.source,
          override_type: item.override_type,
        },
      ]),
    );
  } catch (error) {
    branchAvailability.value = {};
    toast.error(
      `Gagal memuat ketersediaan cabang: ${normalizeError(error).message}`,
    );
  } finally {
    branchAvailabilityLoading.value = false;
  }
}

async function setBranchAvailability(
  variantId: number,
  override: "include" | "exclude" | "inherit",
) {
  if (branchForAllocation.value === "") {
    toast.error("Pilih cabang terlebih dahulu.");
    return;
  }
  branchBusy.value = true;
  try {
    if (override === "inherit") {
      await productService.clearVariantBranchOverride(
        Number(branchForAllocation.value),
        variantId,
      );
    } else {
      await productService.includeVariantAtBranch(
        Number(branchForAllocation.value),
        variantId,
        override,
      );
    }
    await loadBranchAvailability();
    toast.success(
      override === "inherit"
        ? "Override cabang dihapus."
        : `Ketersediaan varian diperbarui: ${override === "include" ? "tersedia" : "tidak tersedia"}.`,
    );
  } catch (error) {
    toast.error(normalizeError(error).message);
  } finally {
    branchBusy.value = false;
  }
}

watch(branchForAllocation, loadBranchAvailability);
watch(
  () => props.productId,
  () => {
    branchForAllocation.value = "";
    branchAvailability.value = {};
  },
);

defineExpose({
  refreshAvailability: loadBranchAvailability,
});
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="!canBeSold"
      class="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-amber-800 dark:text-amber-300"
    >
      <div class="flex items-start gap-3">
        <AlertCircle
          class="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400"
        />
        <div class="space-y-1">
          <h4 class="font-semibold text-foreground">
            Barang Internal (Tidak Dijual ke Pelanggan)
          </h4>
          <p class="text-xs text-muted-foreground">
            Produk ini berstatus barang internal toko/gudang. Pengaturan
            ketersediaan cabang kasir POS dinonaktifkan karena produk ini tidak
            akan ditawarkan pada transaksi penjualan.
          </p>
        </div>
      </div>
    </div>

    <div
      v-else-if="!isEdit"
      class="rounded-xl border border-primary/20 bg-primary/5 p-5 text-sm"
    >
      <div class="flex items-start gap-3">
        <Store class="mt-0.5 size-5 shrink-0 text-primary" />
        <div class="space-y-1">
          <h4 class="font-semibold text-foreground">
            Ketersediaan Cabang Otomatis
          </h4>
          <p class="text-xs text-muted-foreground">
            Setelah produk disimpan, ketersediaan di cabang akan otomatis
            mengikuti <strong>Assortment Group</strong> default yang berlaku.
            Anda juga dapat mengatur override ketersediaan khusus per cabang
            pada halaman edit.
          </p>
        </div>
      </div>
    </div>

    <template v-else>
      <div
        v-if="loadingBranches"
        class="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
      >
        <Spinner class="size-3.5" /> Memuat daftar cabang…
      </div>

      <section
        v-if="isEdit && activeVariants.length && branches.length && can('product.update')"
        class="space-y-4 rounded-lg border p-4"
      >
        <div>
          <h3 class="flex items-center gap-2 font-medium">
            <Store class="size-4 text-primary" />Ketersediaan per cabang
          </h3>
          <p class="text-sm text-muted-foreground">
            Override ini membuat varian tersedia atau tidak tersedia pada cabang
            terpilih. Pilih “Ikuti assortment” untuk menghapus override.
          </p>
        </div>
        <Field class="max-w-sm">
          <FieldLabel>Cabang</FieldLabel>
          <ComboboxSelect
            v-model="branchForAllocation"
            :options="
              branches.map((branch) => ({
                value: branch.id,
                label: branch.name,
              }))
            "
            placeholder="Pilih cabang"
            search-placeholder="Cari cabang..."
          />
        </Field>
        <div
          v-for="variant in activeVariants"
          :key="variant.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted/30 p-3"
        >
          <div>
            <p class="font-medium">
              {{ variant.sku
              }}<span v-if="variant.name"> · {{ variant.name }}</span>
            </p>
            <p class="text-xs text-muted-foreground">
              {{ variant.is_default ? "Varian default" : "Varian" }}
            </p>
            <span
              v-if="
                branchForAllocation !== '' &&
                !branchAvailabilityLoading &&
                branchAvailability[variant.id]
              "
              class="mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
              :class="
                branchAvailability[variant.id]?.is_available
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'bg-destructive/10 text-destructive'
              "
            >
              {{
                branchAvailability[variant.id]?.is_available
                  ? branchAvailability[variant.id]?.override_type === "include"
                    ? "Tersedia · override"
                    : "Tersedia · assortment"
                  : branchAvailability[variant.id]?.override_type === "exclude"
                    ? "Override · tidak tersedia"
                    : "Tidak masuk assortment"
              }}
            </span>
            <span
              v-else-if="branchAvailabilityLoading"
              class="mt-1 block text-xs text-muted-foreground"
            >
              Memuat status cabang…
            </span>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              :variant="
                branchAvailability[variant.id]?.override_type === 'include'
                  ? 'default'
                  : 'outline'
              "
              :disabled="
                branchBusy ||
                branchAvailabilityLoading ||
                branchForAllocation === ''
              "
              @click="setBranchAvailability(variant.id, 'include')"
            >
              Tersedia
            </Button>
            <Button
              type="button"
              size="sm"
              :variant="
                branchAvailability[variant.id]?.override_type === 'exclude'
                  ? 'destructive'
                  : 'outline'
              "
              :disabled="
                branchBusy ||
                branchAvailabilityLoading ||
                branchForAllocation === '' ||
                !branchAvailability[variant.id]?.override_type
              "
              @click="setBranchAvailability(variant.id, 'exclude')"
            >
              Tidak tersedia
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              :disabled="
                branchBusy ||
                branchAvailabilityLoading ||
                branchForAllocation === ''
              "
              @click="setBranchAvailability(variant.id, 'inherit')"
            >
              Ikuti assortment
            </Button>
          </div>
        </div>
      </section>
    </template>

    <div class="flex justify-between pt-2">
      <Button type="button" variant="outline" @click="emit('prev')">
        <ArrowLeft class="mr-2 size-4" /> Stok & Gudang
      </Button>
      <Button type="button" variant="outline" @click="emit('next')">
        Lanjut ke Harga & Pajak <ArrowRight class="ml-2 size-4" />
      </Button>
    </div>
  </div>
</template>
