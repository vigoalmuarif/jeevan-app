<script setup lang="ts" generic="TOption extends Record<string, unknown>">
import { computed, ref, shallowRef, watch } from "vue";
import { Check, ChevronsUpDown, Loader2, SearchIcon, X } from "@lucide/vue";
import type { HTMLAttributes } from "vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  useServerCombobox,
  type ComboboxFetcher,
  type UseServerComboboxOptions,
} from "@/core/composables/useComboBox";
import { cn } from "@/lib/utils";

interface Props {
  class?: HTMLAttributes["class"];
  modelValue: Array<string | number>;
  fetcher: ComboboxFetcher;
  valueKey?: string;
  labelKey?: string;
  params?: Record<string, unknown>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  selectedLabel?: string;
  maxVisibleChips?: number;
  disabled?: boolean;
  ariaInvalid?: boolean;
  debounce?: number;
  perPage?: number;
  /**
   * Daftar object awal yang sudah terpilih (misal dari data edit)
   * agar label chips langsung tampil tanpa harus fetch server terlebih dahulu.
   */
  initialOptions?: TOption[];
}

const props = withDefaults(defineProps<Props>(), {
  valueKey: "id",
  labelKey: "name",
  placeholder: "Pilih...",
  searchPlaceholder: "Cari...",
  emptyText: "Tidak ada hasil.",
  selectedLabel: "dipilih",
  maxVisibleChips: 4,
  disabled: false,
  ariaInvalid: false,
  debounce: 350,
  perPage: 15,
  params: () => ({}),
  initialOptions: () => [],
});

const emit = defineEmits<{
  "update:modelValue": [value: Array<string | number>];
  "update:selectedOptions": [options: TOption[]];
}>();

const comboboxOptions: UseServerComboboxOptions = {
  fetcher: props.fetcher,
  valueKey: props.valueKey,
  labelKey: props.labelKey,
  params: props.params,
  debounce: props.debounce,
  perPage: props.perPage,
};

const {
  query,
  options,
  isLoading,
  error,
  open: onOpen,
  valueKey,
  labelKey,
} = useServerCombobox(comboboxOptions);

const open = ref(false);
const knownOptions = shallowRef<Map<string, TOption>>(new Map());

watch(
  () => props.initialOptions,
  (list) => {
    if (!list?.length) return;
    const next = new Map(knownOptions.value);
    for (const item of list) {
      const key = String(item[valueKey]);
      next.set(key, item);
    }
    knownOptions.value = next;
  },
  { immediate: true, deep: true },
);

watch(
  options,
  (list) => {
    if (!list?.length) return;
    const next = new Map(knownOptions.value);
    for (const item of list) {
      const key = String(item[valueKey]);
      next.set(key, item as TOption);
    }
    knownOptions.value = next;
  },
  { deep: true },
);

function isSelected(value: string | number) {
  return props.modelValue.some((selected) => String(selected) === String(value));
}

const selectedItems = computed(() =>
  props.modelValue.map((val) => {
    const found = knownOptions.value.get(String(val));
    return {
      value: val,
      label: found ? String(found[labelKey] ?? val) : String(val),
      raw: found ?? null,
    };
  }),
);

const visibleItems = computed(() =>
  selectedItems.value.slice(0, props.maxVisibleChips),
);
const hiddenCount = computed(() =>
  Math.max(0, selectedItems.value.length - visibleItems.value.length),
);

function handleOpenChange(isOpen: boolean) {
  open.value = isOpen;
  if (isOpen) onOpen();
}

function toggle(option: TOption) {
  const val = option[valueKey] as string | number;
  const key = String(val);
  if (!knownOptions.value.has(key)) {
    const nextMap = new Map(knownOptions.value);
    nextMap.set(key, option);
    knownOptions.value = nextMap;
  }

  const next = isSelected(val)
    ? props.modelValue.filter((selected) => String(selected) !== key)
    : [...props.modelValue, val];
  emit("update:modelValue", next);
  emit(
    "update:selectedOptions",
    next
      .map((v) => knownOptions.value.get(String(v)))
      .filter((item): item is TOption => Boolean(item)),
  );
}

function remove(value: string | number) {
  const key = String(value);
  const next = props.modelValue.filter((selected) => String(selected) !== key);
  emit("update:modelValue", next);
  emit(
    "update:selectedOptions",
    next
      .map((v) => knownOptions.value.get(String(v)))
      .filter((item): item is TOption => Boolean(item)),
  );
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <Popover :open="open" @update:open="handleOpenChange">
      <PopoverTrigger as-child>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          :aria-expanded="open"
          :disabled="disabled"
          :aria-invalid="ariaInvalid || undefined"
          :class="
            cn(
              'w-full justify-between text-sm font-normal',
              props.class,
            )
          "
        >
          <span :class="cn('truncate text-sm font-normal', modelValue.length ? 'text-foreground' : 'text-muted-foreground')">
            {{
              modelValue.length
                ? `${modelValue.length} ${selectedLabel}`
                : placeholder
            }}
          </span>
          <ChevronsUpDown class="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        class="w-(--reka-popover-trigger-width) min-w-(--reka-popover-trigger-width) max-w-[calc(100vw-2rem)] p-0"
        :style="{ width: 'var(--reka-popover-trigger-width)' }"
        :collision-padding="8"
      >
        <Command :filter="() => true" :highlight-on-hover="true">
          <InputGroup>
            <InputGroupInput
              v-model="query"
              :placeholder="searchPlaceholder"
            />
            <InputGroupAddon>
              <SearchIcon class="size-4 shrink-0 opacity-50" />
            </InputGroupAddon>
          </InputGroup>

          <CommandList class="max-h-[min(20rem,45dvh)] overflow-y-auto">
            <div
              v-if="isLoading"
              class="flex items-center justify-center py-6 text-sm text-muted-foreground"
            >
              <Loader2 class="mr-2 size-4 animate-spin" />
              Memuat...
            </div>

            <div
              v-else-if="error"
              class="flex min-h-20 items-center justify-center px-4 text-sm text-destructive"
            >
              {{ error }}
            </div>

            <div
              v-else-if="options.length === 0"
              class="flex h-20 items-center justify-center text-sm text-muted-foreground"
            >
              {{ emptyText }}
            </div>

            <CommandGroup v-else>
              <CommandItem
                v-for="option in options"
                :key="String(option[valueKey])"
                :value="String(option[valueKey])"
                :class="cn('text-sm font-normal', isSelected(option[valueKey] as string | number) && 'font-medium text-foreground')"
                @select="toggle(option as TOption)"
              >
                <div class="min-w-0 flex-1">
                  <slot name="option" :option="option as TOption">
                    {{ option[labelKey] }}
                  </slot>
                </div>
                <Check
                  class="ml-auto size-4 shrink-0"
                  :class="
                    isSelected(option[valueKey] as string | number)
                      ? 'opacity-100 text-primary'
                      : 'opacity-0'
                  "
                />
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>

    <div v-if="visibleItems.length" class="flex flex-wrap items-center gap-1.5">
      <Badge
        v-for="item in visibleItems"
        :key="String(item.value)"
        variant="secondary"
        class="gap-1 pr-1 font-normal"
      >
        <span class="max-w-44 truncate">{{ item.label }}</span>
        <button
          type="button"
          class="rounded-sm opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-label="`Hapus ${item.label}`"
          @click="remove(item.value)"
        >
          <X class="size-3" />
        </button>
      </Badge>
      <Badge v-if="hiddenCount" variant="outline">+{{ hiddenCount }} lainnya</Badge>
    </div>
  </div>
</template>
