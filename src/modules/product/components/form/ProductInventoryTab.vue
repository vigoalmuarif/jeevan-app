<script setup lang="ts">
import { ArrowLeft, ArrowRight, Boxes, Store } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";

export interface InventoryFormState {
  type: "product" | "service";
  track_stock: boolean;
  min_stock: number | "";
  weight: number | "";
}

const props = defineProps<{
  form: InventoryFormState;
  errors: Record<string, string>;
}>();

const emit = defineEmits<{
  prev: [];
  next: [];
}>();

function messageFor(key: string) {
  return props.errors[key] ?? "";
}
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
      <div>
        <h2 class="flex items-center gap-2 font-semibold">
          <Boxes class="size-4 text-primary" />Persediaan dan stok
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">
          Atur pelacakan stok fisik, peringatan batas minimum, dan spesifikasi
          berat barang.
        </p>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex items-center gap-3 sm:col-span-2">
          <Switch
            id="track-stock"
            v-model="form.track_stock"
            :disabled="form.type === 'service'"
          />
          <FieldLabel for="track-stock" class="font-medium">
            Kelola stok fisik di gudang{{
              form.type === "service"
                ? " (layanan jasa tidak menyimpan stok fisik)"
                : ""
            }}
          </FieldLabel>
        </div>
        <Field v-if="form.track_stock">
          <FieldLabel for="min-stock">
            Batas minimum stok (Reorder Alert)
          </FieldLabel>
          <Input
            id="min-stock"
            v-model.number="form.min_stock"
            type="number"
            min="0"
            step="any"
            placeholder="0"
          />
          <FieldError>{{ messageFor("min_stock") }}</FieldError>
        </Field>
        <Field>
          <FieldLabel for="weight">
            Berat per satuan dasar (kg, opsional)
          </FieldLabel>
          <Input
            id="weight"
            v-model.number="form.weight"
            type="number"
            min="0"
            step="any"
            placeholder="0"
          />
          <FieldError>{{ messageFor("weight") }}</FieldError>
        </Field>
      </div>
      <div
        class="rounded-xl border bg-muted/20 p-4 text-sm text-muted-foreground"
      >
        <h4 class="flex items-center gap-2 font-medium text-foreground">
          <Store class="size-4 text-primary" /> Lokasi Penyimpanan Fisik (Gudang
          / Warehouse)
        </h4>
        <p class="mt-1 text-xs leading-relaxed">
          Stok barang secara fisik disimpan dan dicatat pada masing-masing
          <strong>Gudang</strong> yang terafiliasi dengan cabang Anda.
          Penambahan stok (penerimaan barang dari supplier / Purchase Receipt),
          mutasi antar-gudang, dan stock opname dicatat melalui modul
          <strong>Inventori</strong>.
        </p>
      </div>
    </section>

    <div class="flex justify-between pt-2">
      <Button type="button" variant="outline" @click="emit('prev')">
        <ArrowLeft class="mr-2 size-4" /> Varian & Satuan
      </Button>
      <Button type="button" variant="outline" @click="emit('next')">
        Lanjut ke Cabang <ArrowRight class="ml-2 size-4" />
      </Button>
    </div>
  </div>
</template>
