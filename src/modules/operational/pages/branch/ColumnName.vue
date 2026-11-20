<script setup lang="ts">
defineProps<{
  row: {
    name: string;
    code: string;
    is_main: boolean;
  };
}>();
</script>

<template>
  <div class="flex flex-col gap-1 py-1">
    <div class="flex items-center gap-2 flex-wrap">
      <span class="font-medium text-foreground tracking-tight text-sm">
        {{ row.name }}
      </span>
      <span
        v-if="row.is_main"
        class="inline-flex items-center gap-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[11px] font-medium border border-amber-500/20"
      >
        <span class="size-1.5 rounded-full bg-amber-500" />
        Pusat
      </span>
    </div>
    <div class="flex items-center gap-2 text-xs text-muted-foreground">
      <span class="font-mono text-[11px] bg-muted/60 text-muted-foreground px-1.5 py-0.5 rounded border border-border/60">
        {{ row.code }}
      </span>
    </div>
  </div>
</template>
