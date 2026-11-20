<script setup lang="ts">
import { ArrowLeft, Images, ShieldCheck } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldError } from "@/components/ui/field";
import type { ProductImage } from "@/core/types/product.types";

defineProps<{
  existingImages: ProductImage[];
  selectedImages: Array<{ file: File; preview: string }>;
  imageCount: number;
  imageError: string;
  imageServerError: string;
  imagesFieldError?: string;
}>();

const emit = defineEmits<{
  selectImages: [event: Event];
  removeExisting: [image: ProductImage];
  removeSelected: [index: number];
  prev: [];
}>();
</script>

<template>
  <div class="space-y-6">
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <section class="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <div>
            <h2 class="flex items-center gap-2 font-semibold">
              <Images class="size-4 text-primary" />Gambar produk
            </h2>
            <p class="mt-1 text-sm text-muted-foreground">
              Tambahkan hingga lima gambar. Format JPG, PNG, WEBP, maksimal 5 MB
              per gambar.
            </p>
          </div>
          <Field
            :data-invalid="!!imageError || !!imagesFieldError"
            class="gap-2"
          >
            <label
              for="product-images"
              class="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 py-5 text-center transition hover:border-primary/50 hover:bg-primary/5"
              :class="imageCount >= 5 ? 'cursor-not-allowed opacity-60' : ''"
            >
              <span
                class="mb-2 flex size-10 items-center justify-center rounded-full bg-primary/10 text-xl text-primary"
              >
                ＋
              </span>
              <span class="font-medium">Pilih gambar</span>
              <span class="mt-1 text-xs text-muted-foreground">
                {{ imageCount }} dari 5 gambar
              </span>
              <Input
                id="product-images"
                class="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                :disabled="imageCount >= 5"
                @change="(event: Event) => emit('selectImages', event)"
              />
            </label>
            <FieldError>{{ imageError || imageServerError }}</FieldError>
          </Field>

          <div v-if="imageCount" class="grid grid-cols-2 gap-3">
            <div
              v-for="image in existingImages"
              :key="`existing-${image.id}`"
              class="group relative aspect-square overflow-hidden rounded-lg border bg-muted"
            >
              <img
                :src="image.url"
                :alt="image.original_name || 'Gambar produk'"
                class="size-full object-cover"
                loading="lazy"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon"
                class="absolute right-2 top-2 size-7 opacity-90"
                :aria-label="`Hapus ${image.original_name || 'gambar produk'}`"
                @click="emit('removeExisting', image)"
              >
                ×
              </Button>
            </div>
            <div
              v-for="(image, index) in selectedImages"
              :key="`selected-${image.preview}`"
              class="relative aspect-square overflow-hidden rounded-lg border bg-muted"
            >
              <img
                :src="image.preview"
                :alt="image.file.name"
                class="size-full object-cover"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon"
                class="absolute right-2 top-2 size-7 opacity-90"
                :aria-label="`Hapus ${image.file.name}`"
                @click="emit('removeSelected', index)"
              >
                ×
              </Button>
              <span
                class="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-1 text-xs text-white"
              >
                {{ image.file.name }}
              </span>
            </div>
          </div>
          <p v-else class="text-center text-xs text-muted-foreground">
            Gambar membantu pelanggan mengenali produk di katalog.
          </p>
        </section>
      </div>

      <div>
        <section
          class="rounded-xl border bg-muted/20 p-5 text-sm text-muted-foreground"
        >
          <h2 class="flex items-center gap-2 font-medium text-foreground">
            <ShieldCheck class="size-4 text-primary" />Sebelum menyimpan
          </h2>
          <ul class="mt-3 list-inside list-disc space-y-2">
            <li>Pastikan nama dan SKU mudah dikenali.</li>
            <li>Harga dasar disimpan per satuan varian.</li>
            <li>Saldo awal dicatat dari menu Penyesuaian Stok.</li>
            <li>Ketersediaan cabang mengikuti assortment group.</li>
          </ul>
        </section>
      </div>
    </div>

    <div class="flex justify-start pt-2">
      <Button type="button" variant="outline" @click="emit('prev')">
        <ArrowLeft class="mr-2 size-4" /> Harga & Pajak
      </Button>
    </div>
  </div>
</template>
