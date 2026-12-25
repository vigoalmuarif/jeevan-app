<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, ChevronsUpDown } from '@lucide/vue'
import type { HTMLAttributes } from 'vue'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface ComboboxOption { value: string | number; label: string; group?: string }
const props = withDefaults(defineProps<{
  modelValue: string | number
  options: ComboboxOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  ariaInvalid?: boolean
  class?: HTMLAttributes['class']
}>(), {
  placeholder: 'Pilih...', searchPlaceholder: 'Cari pilihan...', emptyText: 'Tidak ada hasil.', disabled: false,
  ariaInvalid: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: string | number] }>()
const open = ref(false)
const search = ref('')
const selectedLabel = computed(() => props.options.find((option) => String(option.value) === String(props.modelValue))?.label)
const groupedOptions = computed(() => {
  const hasGroups = props.options.some(option => Boolean(option.group))
  if (!hasGroups) {
    return [{ heading: undefined as string | undefined, items: props.options }]
  }
  const map = new Map<string, ComboboxOption[]>()
  for (const option of props.options) {
    const key = option.group || 'Lainnya'
    const bucket = map.get(key) ?? []
    bucket.push(option)
    map.set(key, bucket)
  }
  return Array.from(map.entries()).map(([heading, items]) => ({ heading, items }))
})
watch(open, (value) => { if (!value) search.value = '' })
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        type="button"
        variant="outline"
        role="combobox"
        :aria-expanded="open"
        :aria-invalid="ariaInvalid || undefined"
        :disabled="disabled"
        :class="cn('w-full justify-between font-normal', props.class)"
      >
        <span class="truncate" :class="!selectedLabel && 'text-muted-foreground'">{{ selectedLabel || placeholder }}</span>
        <ChevronsUpDown class="size-4 shrink-0 opacity-50" />
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-(--reka-popover-trigger-width) min-w-(--reka-popover-trigger-width) p-0" align="start">
      <Command :model-value="String(modelValue ?? '')" selection-behavior="replace" :highlight-on-hover="true">
        <CommandInput v-model="search" :placeholder="searchPlaceholder" />
        <CommandList>
          <CommandEmpty>{{ emptyText }}</CommandEmpty>
          <template
            v-for="(group, groupIndex) in groupedOptions"
            :key="group.heading || '__default__'"
          >
            <CommandSeparator v-if="groupIndex > 0" class="my-1" />
            <CommandGroup :heading="group.heading">
              <CommandItem
                v-for="option in group.items"
                :key="String(option.value)"
                :value="String(option.value)"
                :class="cn(
                  group.heading && 'pl-3.5',
                  String(option.value) === String(modelValue) && 'font-medium text-foreground',
                )"
                @select="emit('update:modelValue', option.value); open = false"
              >
                <span class="truncate">{{ option.label }}</span>
                <Check
                  class="ml-auto size-4 shrink-0 text-primary"
                  :class="String(option.value) === String(modelValue) ? 'opacity-100' : 'opacity-0'"
                />
              </CommandItem>
            </CommandGroup>
          </template>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>
