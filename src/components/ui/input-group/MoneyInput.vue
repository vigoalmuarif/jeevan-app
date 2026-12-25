<script setup lang="ts">
import { nextTick, ref, watch } from "vue"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"

const props = withDefaults(defineProps<{
  modelValue: number | string | null | undefined
  disabled?: boolean
  placeholder?: string
  class?: string
  inputClass?: string
  allowDecimal?: boolean
  maxFractionDigits?: number
  ariaInvalid?: boolean
}>(), {
  disabled: false,
  placeholder: "0",
  allowDecimal: false,
  maxFractionDigits: 2,
  ariaInvalid: false,
})

const emit = defineEmits<{
  "update:modelValue": [value: number | ""]
}>()

const display = ref("")
const editing = ref(false)

function formatNumber(value: number | string | null | undefined): string {
  if (value === "" || value === null || value === undefined) return ""
  const amount = Number(value)
  if (!Number.isFinite(amount)) return ""

  if (!props.allowDecimal) {
    return new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(Math.round(amount))
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: props.maxFractionDigits,
  }).format(amount)
}

function formatIntegerDigits(digits: string): string {
  if (!digits) return ""
  const normalized = digits.replace(/^0+(?=\d)/, "")
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

function normalizeInput(raw: string): { displayValue: string; numericValue: number | "" } {
  const cleaned = raw.replace(/^Rp\s*/i, "")

  if (!props.allowDecimal) {
    // Titik (.) selalu diperlakukan sebagai pemisah ribuan, bukan desimal.
    const digits = cleaned.replace(/\D/g, "")
    if (!digits) {
      return { displayValue: "", numericValue: "" }
    }
    const normalizedDigits = digits.replace(/^0+(?=\d)/, "")
    const displayValue = formatIntegerDigits(normalizedDigits)
    const parsed = Number(normalizedDigits)
    return {
      displayValue,
      numericValue: Number.isFinite(parsed) ? parsed : "",
    }
  }

  // Mode desimal eksplisit: hanya koma (,) yang menjadi pemisah desimal; titik (.) selalu pemisah ribuan.
  const withoutThousands = cleaned.replace(/\./g, "").replace(/[^\d,]/g, "")
  const commaIndex = withoutThousands.indexOf(",")
  const hasComma = commaIndex >= 0
  const rawInt = (hasComma ? withoutThousands.slice(0, commaIndex) : withoutThousands).replace(/\D/g, "")
  const rawFrac = hasComma
    ? withoutThousands.slice(commaIndex + 1).replace(/\D/g, "").slice(0, props.maxFractionDigits)
    : ""

  if (!rawInt && !rawFrac) {
    return { displayValue: hasComma ? "0," : "", numericValue: "" }
  }

  const normalizedInt = rawInt ? rawInt.replace(/^0+(?=\d)/, "") : "0"
  const formattedInt = formatIntegerDigits(normalizedInt)
  const displayValue = hasComma ? `${formattedInt},${rawFrac}` : formattedInt
  const parsed = Number(hasComma ? `${normalizedInt}.${rawFrac || "0"}` : normalizedInt)

  return {
    displayValue,
    numericValue: Number.isFinite(parsed) ? parsed : "",
  }
}

function onInput(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return

  const rawValue = input.value
  const caret = input.selectionStart ?? rawValue.length
  const beforeCaret = rawValue.slice(0, caret)

  const commaIndexInRaw = props.allowDecimal ? rawValue.indexOf(",") : -1
  const caretAfterDecimal = props.allowDecimal && commaIndexInRaw >= 0 && caret > commaIndexInRaw
  const digitsBeforeCaret = beforeCaret.replace(/\D/g, "").length
  const fractionDigitsBeforeCaret = caretAfterDecimal
    ? rawValue.slice(commaIndexInRaw + 1, caret).replace(/\D/g, "").length
    : 0

  const { displayValue, numericValue } = normalizeInput(rawValue)
  display.value = displayValue
  // Sinkronkan langsung ke DOM agar karakter non-digit yang ditolak tidak tertinggal
  if (input.value !== displayValue) {
    input.value = displayValue
  }
  emit("update:modelValue", numericValue)

  nextTick(() => {
    let nextCaret = displayValue.length
    if (caretAfterDecimal) {
      const outputCommaIndex = displayValue.indexOf(",")
      if (outputCommaIndex >= 0) {
        nextCaret = Math.min(displayValue.length, outputCommaIndex + 1 + fractionDigitsBeforeCaret)
      }
    } else {
      nextCaret = 0
      let digitCount = 0
      while (nextCaret < displayValue.length && digitCount < digitsBeforeCaret) {
        const ch = displayValue[nextCaret]
        if (ch && /\d/.test(ch)) digitCount += 1
        nextCaret += 1
      }
    }
    input.setSelectionRange(nextCaret, nextCaret)
  })
}

function onFocus() {
  editing.value = true
  display.value = formatNumber(props.modelValue)
}

function onBlur() {
  editing.value = false
  display.value = formatNumber(props.modelValue)
}

watch(
  () => props.modelValue,
  value => {
    if (!editing.value) {
      display.value = formatNumber(value)
    }
  },
  { immediate: true },
)
</script>

<template>
  <InputGroup :class="props.class">
    <InputGroupAddon><span>Rp</span></InputGroupAddon>
    <InputGroupInput
      :model-value="display"
      type="text"
      :inputmode="allowDecimal ? 'decimal' : 'numeric'"
      :class="[
        'tabular-nums',
        props.class?.includes('text-right') ? 'text-right' : '',
        props.inputClass,
      ]"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-invalid="ariaInvalid || undefined"
      @input="onInput"
      @focus="onFocus"
      @blur="onBlur"
    />
  </InputGroup>
</template>
