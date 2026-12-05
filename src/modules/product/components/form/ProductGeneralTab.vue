<script setup lang="ts">
import { computed } from "vue";
import { ArrowRight, Package } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import ComboboxSelect from "@/components/ui/combobox/ComboboxSelect.vue";
import ServerComboBox from "@/components/server-combobox/ServerComboBox.vue";
import ServerMultiComboBox from "@/components/server-combobox/ServerMultiComboBox.vue";
import type { ComboboxFetcher } from "@/core/composables/useComboBox";
import type { Product } from "@/core/types/product.types";
import { brandService } from "../../services/brand.service";
import { categoryService } from "../../services/category.service";

export interface GeneralFormState {
  type: "product" | "raw_material" | "semi_finished" | "service";
  name: string;
  description: string;
  brand_id: number | "";
  category_ids: number[];
  can_be_sold: boolean;
  can_be_purchased?: boolean;
  is_active: boolean;
}

const props = defineProps<{
  form: GeneralFormState;
  isEdit: boolean;
  managedProduct?: Product;
  errors: Record<string, string>;
}>();

const emit = defineEmits<{
  next: [];
}>();

const brandFetcher: ComboboxFetcher = async (search, params, options) =>
  (await brandService.search(search, params, options)) as unknown as Record<
    string,
    unknown
  >[];

const categoryFetcher: ComboboxFetcher = async (search, params, options) =>
  (await categoryService.search(search, params, options)) as unknown as Record<
    string,
    unknown
  >[];

const brandModel = computed<number | null>({
  get: () => (props.form.brand_id === "" ? null : Number(props.form.brand_id)),
  set: (value) => {
    props.form.brand_id =
      value === null || value === undefined ? "" : Number(value);
  },
});

function messageFor(key: string) {
  return props.errors[key] ?? "";
}
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
      <div>
        <h2 class="flex items-center gap-2 font-semibold">
          <Package class="size-4 text-primary" />Informasi produk
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">
          Nama dan pengelompokan yang tampil di katalog.
        </p>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <Field :data-invalid="!!messageFor('name')">
          <FieldLabel for="product-name">Nama Produk</FieldLabel>
          <Input
            id="product-name"
            v-model="form.name"
            required
            maxlength="255"
            placeholder="Contoh: Kopi Arabika"
          />
          <FieldError>{{ messageFor("name") }}</FieldError>
        </Field>
        <Field>
          <FieldLabel for="product-type">Jenis</FieldLabel>
          <ComboboxSelect
            id="product-type"
            v-model="form.type"
            :options="[
              { value: 'product', label: 'Produk jadi / Menu' },
              { value: 'raw_material', label: 'Bahan baku' },
              { value: 'service', label: 'Jasa' },
            ]"
            placeholder="Pilih jenis"
            :disabled="isEdit"
          />
        </Field>
        <Field :data-invalid="!!messageFor('brand_id')">
          <FieldLabel for="product-brand">Merek</FieldLabel>
          <ServerComboBox
            v-model="brandModel"
            :fetcher="brandFetcher"
            :params="{ filter: { is_active: 1 } }"
            :initial-option="managedProduct?.brand ?? null"
            placeholder="Tanpa merek (opsional)"
            search-placeholder="Cari merek..."
            empty-text="Merek tidak ditemukan."
            :aria-invalid="!!messageFor('brand_id')"
          />
          <FieldError>{{ messageFor("brand_id") }}</FieldError>
        </Field>
        <Field :data-invalid="!!messageFor('category_ids')">
          <FieldLabel>Kategori</FieldLabel>
          <ServerMultiComboBox
            v-model="form.category_ids"
            :fetcher="categoryFetcher"
            :params="{ filter: { is_active: 1 } }"
            :initial-options="managedProduct?.categories ?? []"
            placeholder="Pilih kategori"
            search-placeholder="Cari kategori..."
            empty-text="Kategori tidak ditemukan."
            selected-label="kategori dipilih"
            :aria-invalid="!!messageFor('category_ids')"
          />
          <p class="text-xs text-muted-foreground">
            Pilih satu atau beberapa kategori. Ketik untuk mencari dari server.
          </p>
          <FieldError>{{ messageFor("category_ids") }}</FieldError>
        </Field>
      </div>
      <Field>
        <FieldLabel for="product-description">Deskripsi</FieldLabel>
        <Textarea
          id="product-description"
          v-model="form.description"
          rows="2"
          placeholder="Informasi tambahan produk"
        />
      </Field>
      <div class="rounded-xl border bg-muted/20 p-4 sm:col-span-2">
        <div class="flex items-start justify-between gap-4">
          <div class="space-y-0.5">
            <FieldLabel
              for="product-can-be-sold"
              class="text-base font-medium"
            >
              Dapat Dijual ke Pelanggan (POS & Kasir)
            </FieldLabel>
            <p class="text-xs text-muted-foreground">
              Aktifkan jika produk ditujukan untuk transaksi penjualan ke
              pelanggan. Matikan jika produk ini adalah barang
              operasional/internal (seperti kertas struk kasir, plastik belanja,
              seragam karyawan, perlengkapan toko, atau bahan baku dapur)
              sehingga tidak akan muncul di aplikasi kasir POS.
            </p>
          </div>
          <Switch id="product-can-be-sold" v-model="form.can_be_sold" />
        </div>
      </div>
      <div v-if="isEdit" class="flex items-center gap-3 pt-2 sm:col-span-2">
        <Switch id="product-active" v-model="form.is_active" />
        <FieldLabel for="product-active" class="font-medium">
          Status Produk Aktif (Dapat Ditransaksikan)
        </FieldLabel>
      </div>
    </section>

    <div class="flex justify-end pt-2">
      <Button type="button" variant="outline" @click="emit('next')">
        Lanjut ke Pemasok <ArrowRight class="ml-2 size-4" />
      </Button>
    </div>
  </div>
</template>
