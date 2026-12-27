<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { HugeiconsIcon } from "@hugeicons/vue";
import { SparklesIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ROUNDING_STEP_OPTIONS,
  calculateSellingPriceFromCost,
  computeProfitSummary,
  loadPricingCalcPrefs,
  savePricingCalcPrefs,
  type PricingCalcMethod,
  type RoundingStep,
} from "../../utils/pricingCalculator";

const props = withDefaults(
  defineProps<{
    cost: number | string | null | undefined;
    disabled?: boolean;
    label?: string;
  }>(),
  {
    disabled: false,
    label: "Hitung dari HPP",
  },
);

const emit = defineEmits<{
  apply: [price: number];
}>();

const open = ref(false);
const initial = loadPricingCalcPrefs();
const method = ref<PricingCalcMethod>(initial.method);
const percent = ref<number | "">(initial.percent);
const roundingStep = ref<RoundingStep>(initial.roundingStep);

const quickPresets = [15, 20, 30, 50];

const numericCost = computed(() => Number(props.cost || 0));
const numericPercent = computed(() =>
  percent.value === "" ? NaN : Number(percent.value),
);

const calculatedPrice = computed(() =>
  calculateSellingPriceFromCost(
    numericCost.value,
    numericPercent.value,
    method.value,
    roundingStep.value,
  ),
);

const previewSummary = computed(() =>
  calculatedPrice.value !== null
    ? computeProfitSummary(numericCost.value, calculatedPrice.value)
    : null,
);

const validationHint = computed(() => {
  if (numericCost.value <= 0) {
    return "Isi Harga Modal (HPP) lebih besar dari Rp 0 terlebih dahulu.";
  }
  if (Number.isNaN(numericPercent.value) || numericPercent.value < 0) {
    return "Masukkan persentase 0 atau lebih.";
  }
  if (method.value === "margin" && numericPercent.value >= 100) {
    return "Target margin harus kurang dari 100%.";
  }
  return "";
});

watch(open, (isOpen) => {
  if (isOpen) {
    const latest = loadPricingCalcPrefs();
    method.value = latest.method;
    percent.value = latest.percent;
    roundingStep.value = latest.roundingStep;
  }
});

const currencyFormat = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function formatRupiah(value: number): string {
  return currencyFormat.format(value);
}

function handleApply() {
  if (calculatedPrice.value === null) return;
  savePricingCalcPrefs({
    method: method.value,
    percent: Number(numericPercent.value),
    roundingStep: roundingStep.value,
  });
  emit("apply", calculatedPrice.value);
  open.value = false;
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:pointer-events-none disabled:opacity-50"
        :disabled="disabled"
      >
        <HugeiconsIcon :icon="SparklesIcon" class="size-3" aria-hidden="true" />
        {{ label }}
      </button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-80 space-y-3.5 p-4">
      <div class="space-y-0.5">
        <p class="text-sm font-semibold text-foreground">
          Kalkulator Harga Jual
        </p>
        <p class="text-xs text-muted-foreground">
          Hitung otomatis dari HPP, tetap bisa diubah manual kapan saja.
        </p>
      </div>

      <!-- Segmented Method Toggle -->
      <div class="grid grid-cols-2 rounded-lg border border-border/75 bg-muted/50 p-0.5">
        <button
          type="button"
          class="rounded-md px-2 py-1.5 text-xs font-medium transition-all"
          :class="
            method === 'markup'
              ? 'bg-card text-foreground shadow-2xs ring-1 ring-border/70'
              : 'text-muted-foreground hover:text-foreground'
          "
          @click="method = 'markup'"
        >
          Markup (% HPP)
        </button>
        <button
          type="button"
          class="rounded-md px-2 py-1.5 text-xs font-medium transition-all"
          :class="
            method === 'margin'
              ? 'bg-card text-foreground shadow-2xs ring-1 ring-border/70'
              : 'text-muted-foreground hover:text-foreground'
          "
          @click="method = 'margin'"
        >
          Margin (% Jual)
        </button>
      </div>

      <!-- Persentase + Preset Chips -->
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label class="text-xs font-medium text-foreground">
            {{ method === "markup" ? "Persentase Markup" : "Target Gross Margin" }}
          </label>
          <div class="flex items-center gap-1">
            <button
              v-for="preset in quickPresets"
              :key="preset"
              type="button"
              class="rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors"
              :class="
                Number(percent) === preset
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground'
              "
              @click="percent = preset"
            >
              {{ preset }}%
            </button>
          </div>
        </div>
        <div class="relative">
          <Input
            :model-value="percent === '' ? '' : String(percent)"
            type="number"
            min="0"
            :max="method === 'margin' ? '99.9' : undefined"
            step="0.5"
            placeholder="25"
            class="pr-8 tabular-nums"
            @update:model-value="
              (val) => {
                percent = val === '' ? '' : Number(val);
              }
            "
            @keydown.enter.prevent="handleApply"
          />
          <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
            %
          </span>
        </div>
      </div>

      <!-- Pembulatan -->
      <div class="space-y-1.5">
        <label class="text-xs font-medium text-foreground">Pembulatan Harga</label>
        <Select
          :model-value="String(roundingStep)"
          @update:model-value="
            (val) => {
              roundingStep = Number(val) as RoundingStep;
            }
          "
        >
          <SelectTrigger class="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="opt in ROUNDING_STEP_OPTIONS"
              :key="opt.value"
              :value="String(opt.value)"
              class="text-xs"
            >
              {{ opt.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <!-- Live Preview -->
      <div
        v-if="validationHint"
        class="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400"
      >
        {{ validationHint }}
      </div>
      <div
        v-else-if="calculatedPrice !== null && previewSummary"
        class="space-y-1 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-xs dark:border-emerald-500/20 dark:bg-emerald-500/10"
      >
        <div class="flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-300">
          <span>Hasil Harga Jual</span>
          <strong class="text-sm font-semibold tabular-nums">
            {{ formatRupiah(calculatedPrice) }}
          </strong>
        </div>
        <div class="flex items-center justify-between gap-2 text-[11px] text-emerald-700/90 tabular-nums dark:text-emerald-400/90">
          <span>Profit {{ formatRupiah(previewSummary.profit) }}</span>
          <span>Margin {{ previewSummary.marginPercent.toFixed(1) }}%</span>
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 pt-0.5">
        <Button type="button" variant="ghost" size="sm" @click="open = false">
          Batal
        </Button>
        <Button
          type="button"
          size="sm"
          :disabled="calculatedPrice === null"
          @click="handleApply"
        >
          Terapkan
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
