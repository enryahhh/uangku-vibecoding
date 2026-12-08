<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { TabsTrigger as RekaTabsTrigger, type TabsTriggerProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<TabsTriggerProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaTabsTrigger
    :value="props.value"
    :disabled="props.disabled"
    :as="props.as"
    :as-child="props.asChild"
    :class="
      cn(
        'inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:border data-[state=active]:border-border',
        props.class,
      )
    "
  >
    <slot />
  </RekaTabsTrigger>
</template>
